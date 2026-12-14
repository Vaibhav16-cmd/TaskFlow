import 'dotenv/config'
import assert from 'node:assert/strict'
import { it } from 'node:test'
import mongoose from 'mongoose'
import { describeSafeMongoTarget } from '../src/config/db.js'
import { TASK_EVENT_TYPES } from '../src/constants/domainConstants.js'
import { Project, Task, TaskEvent, User } from '../src/models/index.js'
import { buildDemoSeedPayload, SEED_TASK_IDS } from '../src/seeds/demoSeedData.js'
import { repairDemoHistory, repairOptions } from '../src/seeds/repairDemoTaskHistory.js'

const database = 'taskflow_test'
const options = { database, apply: false }
const applyOptions = (report) => ({
  database, apply: true, confirmDatabase: database, expectedPlan: report.planDigest,
})
const { ObjectId } = mongoose.Types
const creation = TASK_EVENT_TYPES.TASK_CREATED

it('guards database selection and requires explicit confirmation plus a reviewed plan', async () => {
  assert.throws(() => repairOptions(['--db=admin']), /Specify/)
  assert.throws(() => repairOptions(['--db=taskflow_test', '--apply']), /exact --confirm-db/)
  assert.throws(() => repairOptions(['--db=taskflow_test', '--apply', '--confirm-db=taskflow']), /exact --confirm-db/)
  assert.throws(() => repairOptions(['--db=taskflow_test', '--apply', '--confirm-db=taskflow_test']), /expect-plan/)
  assert.throws(() => repairOptions(['--db=taskflow_test', '--confirm-db=taskflow_test']), /only valid/)
  assert.deepEqual(repairOptions(['--db=taskflow_test']), {
    ...options, confirmDatabase: undefined, expectedPlan: undefined,
  })
  const wrongClient = { db: () => ({ databaseName: 'taskflow' }) }
  await assert.rejects(repairDemoHistory(wrongClient, options), /Connected database does not match/)
})

const testUri = process.env.TEST_MONGODB_URI?.trim()
it('audits and repairs only canonical tasks on taskflow_test with idempotency and rollback', {
  skip: !testUri && 'Set TEST_MONGODB_URI to the isolated taskflow_test database.',
}, async () => {
  assert.notEqual(testUri, process.env.MONGODB_URI?.trim())
  assert.equal(describeSafeMongoTarget(testUri).database, database)
  const client = new mongoose.mongo.MongoClient(testUri, { serverSelectionTimeoutMS: 10000 })
  const inserted = []
  try {
    await client.connect()
    const db = client.db()
    assert.equal(db.databaseName, database)
    const tasks = db.collection(Task.collection.name)
    const projects = db.collection(Project.collection.name)
    const users = db.collection(User.collection.name)
    const events = db.collection(TaskEvent.collection.name)
    const manifest = await buildDemoSeedPayload(new Date('2024-04-10T00:00:00Z'))
    const transform = async (Model, payload) => {
      const doc = new Model(payload)
      await doc.validate()
      return doc.toObject({ transform: false })
    }
    async function add(collection, model, payload) {
      const doc = await transform(model, payload)
      await collection.insertOne(doc)
      inserted.push([collection, doc._id])
    }
    for (const user of manifest.users.filter(({ _id }) =>
      manifest.tasks.some(({ createdBy }) => createdBy === _id))) {
      await add(users, User, user)
    }
    for (const project of manifest.projects) await add(projects, Project, project)

    const testCases = new Map([
      [SEED_TASK_IDS.FINX_5, {}],
      [SEED_TASK_IDS.HLTH_4, {}],
      [SEED_TASK_IDS.FINX_1, {}],
      [SEED_TASK_IDS.LEGC_1, {}],
      [SEED_TASK_IDS.HLTH_3, { isDeleted: true }],
      [SEED_TASK_IDS.RETL_1, { createdBy: new ObjectId() }],
      [SEED_TASK_IDS.RETL_2, { title: 'Changed title without recorded provenance' }],
      [SEED_TASK_IDS.HLTH_2, {}],
    ])
    for (const fixture of manifest.tasks) {
      if (testCases.has(fixture._id)) {
        await add(tasks, Task, { ...fixture, ...testCases.get(fixture._id) })
      }
    }
    const nonDemo = new ObjectId()
    const model = manifest.tasks.find(({ _id }) => _id === SEED_TASK_IDS.FINX_5)
    await add(tasks, Task, { ...model, _id: nonDemo, taskKey: 'FINX-999999', title: 'Non-demo task' })
    const original = manifest.taskEvents.find(({ task, eventType }) => task === SEED_TASK_IDS.FINX_1 && eventType === creation)
    await add(events, TaskEvent, original)
    await add(events, TaskEvent, { ...original, _id: new ObjectId() })
    const already = manifest.taskEvents.find(({ task, eventType }) => task === SEED_TASK_IDS.HLTH_2 && eventType === creation)
    await add(events, TaskEvent, already)
    const commentId = new ObjectId()
    await add(events, TaskEvent, {
      _id: commentId, task: model._id, actor: model.createdBy, eventType: TASK_EVENT_TYPES.COMMENT,
      commentBody: 'Keep this existing history.',
    })

    const ownIds = (collection) => inserted.filter(([target]) => target === collection).map(([, id]) => id)
    const snapshot = (collection) => collection.find({ _id: { $in: ownIds(collection) } }).sort({ _id: 1 }).toArray()
    const otherRecords = await Promise.all([snapshot(tasks), snapshot(projects), snapshot(users), snapshot(events)])
    const countEvents = () => events.countDocuments({ task: { $in: ownIds(tasks) } })
    const before = await countEvents()
    const plan = await repairDemoHistory(client, options)
    assert.equal(plan.eligible, 2)
    assert.equal(plan.inserted, 0)
    assert.equal(plan.duplicateCreation, 1)
    assert.equal(plan.withCreation, 2)
    assert.equal(plan.missingCreation, 6)
    assert.equal(plan.skippedMissing, 4)
    assert.equal(plan.review.some(({ taskId }) => taskId === String(nonDemo)), false)
    const reason = (id) => plan.review.find(({ taskId }) => taskId === id).reasons
    assert.ok(reason(SEED_TASK_IDS.RETL_1).includes('missing_or_invalid_creator'))
    assert.ok(reason(SEED_TASK_IDS.RETL_2).includes('title_differs_from_fixture'))
    assert.ok(reason(SEED_TASK_IDS.LEGC_1).includes('archived_or_unknown_project_state'))
    assert.ok(reason(SEED_TASK_IDS.HLTH_3).includes('soft_deleted_or_unknown_state'))
    assert.equal(await countEvents(), before)

    const abort = {
      db: () => db,
      withSession: (run) => client.withSession((session) => {
        const originalTransaction = session.withTransaction.bind(session)
        session.withTransaction = (work, txnOptions) => originalTransaction(async () => {
          await work()
          throw new Error('Synthetic rollback after the event insert')
        }, txnOptions)
        return run(session)
      }),
    }
    await assert.rejects(repairDemoHistory(abort, applyOptions(plan)), /Synthetic rollback/)
    assert.equal(await countEvents(), before)

    const proposedIds = plan.review.filter((x) => x.proposedEvent).map((x) => new ObjectId(x.proposedEvent.id))
    // These deterministic IDs are owned by this test only after proving absence.
    assert.equal(await events.countDocuments({ _id: { $in: proposedIds } }), 0)
    const settled = await Promise.allSettled([
      repairDemoHistory(client, applyOptions(plan)), repairDemoHistory(client, applyOptions(plan)),
    ])
    for (const id of proposedIds) inserted.push([events, id])
    const successful = settled.filter(({ status }) => status === 'fulfilled')
    assert.equal(successful.length, 1)
    assert.equal(successful[0].value.inserted, 2)
    assert.equal(await countEvents(), before + 2)
    const repaired = await events.find({ _id: { $in: proposedIds } }).toArray()
    assert.equal(repaired.length, 2)
    for (const event of repaired) {
      const { proposedEvent } = plan.review.find(({ taskId }) => taskId === String(event.task))
      assert.equal(event.createdAt.toISOString(), proposedEvent.createdAt)
      assert.equal(String(event.actor), proposedEvent.actorId)
      assert.equal(event.metadata.source, 'demo_seed_fixture')
      assert.equal(event.metadata.reconstructed, true)
      assert.ok(event.metadata.reconstructedAt instanceof Date)
    }
    assert.deepEqual(await Promise.all([snapshot(tasks), snapshot(projects), snapshot(users)]), otherRecords.slice(0, 3))
    const previousIds = otherRecords[3].map(({ _id }) => _id)
    assert.deepEqual(await events.find({ _id: { $in: previousIds } }).sort({ _id: 1 }).toArray(), otherRecords[3])
    const nextPlan = await repairDemoHistory(client, options)
    assert.equal(nextPlan.eligible, 0)
    assert.equal((await repairDemoHistory(client, applyOptions(nextPlan))).inserted, 0)
    assert.equal(await countEvents(), before + 2)
  } finally {
    if (inserted.length) {
      assert.equal(client.db().databaseName, database)
      for (const [collection, id] of inserted.reverse()) await collection.deleteOne({ _id: id })
    }
    await client.close()
  }
})
