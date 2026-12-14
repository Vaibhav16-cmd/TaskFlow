import 'dotenv/config'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import mongoose from 'mongoose'
import { describeSafeMongoTarget } from '../config/db.js'
import { TASK_EVENT_TYPES } from '../constants/domainConstants.js'
import { Project, Task, TaskEvent, User } from '../models/index.js'
import { buildDemoSeedPayload } from './demoSeedData.js'

const SUPPORTED_DATABASES = new Set(['taskflow', 'taskflow_test'])
const creation = TASK_EVENT_TYPES.TASK_CREATED
const { ObjectId } = mongoose.Types

class RepairGuardError extends Error {}

function requireCondition(condition, message) {
  if (!condition) throw new RepairGuardError(message)
}

export function repairOptions(args) {
  const { values } = parseArgs({
    args,
    options: {
      db: { type: 'string' },
      apply: { type: 'boolean' },
      'confirm-db': { type: 'string' },
      'expect-plan': { type: 'string' },
    },
  })
  return validateOptions({
    database: values.db,
    apply: values.apply === true,
    confirmDatabase: values['confirm-db'],
    expectedPlan: values['expect-plan'],
  })
}

function validateOptions(options) {
  const { database, apply, confirmDatabase, expectedPlan } = options
  requireCondition(SUPPORTED_DATABASES.has(database), 'Specify --db=taskflow or --db=taskflow_test.')
  if (apply) {
    requireCondition(confirmDatabase === database, 'Apply requires an exact --confirm-db value.')
    requireCondition(/^[a-f0-9]{64}$/.test(expectedPlan ?? ''), 'Apply requires the reviewed --expect-plan digest.')
  } else {
    requireCondition(!confirmDatabase && !expectedPlan, 'Confirmation flags are only valid with --apply.')
  }
  return options
}

const byId = (docs) => new Map(docs.map((doc) => [String(doc._id), doc]))
const validDate = (date) => date instanceof Date && Number.isFinite(date.getTime())
const iso = (date) => validDate(date) ? date.toISOString() : null

async function audit(db, manifest, session) {
  const tasks = db.collection(Task.collection.name)
  const projects = db.collection(Project.collection.name)
  const users = db.collection(User.collection.name)
  const events = db.collection(TaskEvent.collection.name)
  const ids = manifest.tasks.map(({ _id }) => new ObjectId(_id))
  const creationIds = manifest.taskEvents.filter((event) => event.eventType === creation)
  const templates = new Map(creationIds.map((event) => [String(event.task), event]))
  const fixtureProjects = byId(manifest.projects)
  const persisted = byId(await tasks.find({ _id: { $in: ids } }, {
    session, projection: { taskKey: 1, title: 1, project: 1, createdBy: 1, createdAt: 1, updatedAt: 1, isDeleted: 1 },
  }).toArray())
  const projectMap = byId(await projects.find({ _id: { $in: manifest.projects.map(({ _id }) => new ObjectId(_id)) } }, {
    session, projection: { key: 1, isArchived: 1 },
  }).toArray())
  const creatorIds = [...persisted.values()].map(({ createdBy }) => createdBy).filter((id) => id instanceof ObjectId)
  const creatorMap = byId(await users.find({ _id: { $in: creatorIds } }, { session, projection: { _id: 1 } }).toArray())

  const creationEvents = new Map()
  const reservedIds = new Set(creationIds.map(({ _id }) => _id))
  const occupied = new Set()
  const rows = await events.find({
    $or: [
      { task: { $in: ids }, eventType: creation },
      { _id: { $in: [...reservedIds].map((id) => new ObjectId(id)) } },
    ],
  }, { session, projection: { task: 1, actor: 1, eventType: 1, createdAt: 1 } }).sort({ _id: 1 }).toArray()
  for (const event of rows) {
    const id = String(event._id)
    if (reservedIds.has(id)) occupied.add(id)
    if (event.eventType !== creation) continue
    const task = String(event.task)
    if (!creationEvents.has(task)) creationEvents.set(task, [])
    creationEvents.get(task).push({ id, createdAt: iso(event.createdAt), actorId: String(event.actor ?? '') || null })
  }

  const review = []
  const planned = []
  for (const fixture of manifest.tasks) {
    const task = persisted.get(fixture._id)
    const template = templates.get(fixture._id)
    const project = task && projectMap.get(String(task.project))
    const existing = creationEvents.get(fixture._id) ?? []
    const actorId = task?.createdBy instanceof ObjectId ? String(task.createdBy) : null
    const creatorExists = creatorMap.has(actorId)
    const reasons = []
    if (!task) reasons.push('canonical_task_absent')
    else {
      if (task.taskKey !== fixture.taskKey || String(task.project) !== fixture.project ||
          project?.key !== fixtureProjects.get(fixture.project)?.key) reasons.push('canonical_identity_mismatch')
      if (task.isDeleted !== false) reasons.push('soft_deleted_or_unknown_state')
      if (project?.isArchived !== false) reasons.push('archived_or_unknown_project_state')
      if (!creatorExists) reasons.push('missing_or_invalid_creator')
      else if (actorId !== fixture.createdBy) reasons.push('creator_differs_from_fixture')
      if (task.title !== fixture.title) reasons.push('title_differs_from_fixture')
      if (!validDate(task.createdAt) || !validDate(task.updatedAt) ||
          task.createdAt > task.updatedAt || task.createdAt > new Date() ||
          task.createdAt.toISOString().slice(11) !== fixture.createdAt.toISOString().slice(11)) {
        reasons.push('creation_timestamp_ambiguous')
      }
      if (existing.length > 1) reasons.push('duplicate_creation_events')
      if (existing.length === 1 &&
          (existing[0].actorId !== actorId || existing[0].createdAt !== iso(task.createdAt))) {
        reasons.push('existing_creation_metadata_differs')
      }
      if (existing.length === 0 && occupied.has(template._id)) reasons.push('reserved_event_id_occupied')
    }

    const row = {
      taskKey: fixture.taskKey, taskId: fixture._id, present: Boolean(task),
      creatorId: actorId, creatorExists, taskCreatedAt: iso(task?.createdAt),
      archived: project?.isArchived ?? null, softDeleted: task?.isDeleted ?? null,
      creationEvents: existing, reasons, proposedEvent: null,
    }
    if (existing.length === 0 && reasons.length === 0) {
      row.proposedEvent = {
        id: template._id,
        eventType: creation,
        actorId,
        createdAt: row.taskCreatedAt,
        metadata: { taskKey: fixture.taskKey, source: 'demo_seed_fixture', reconstructed: true },
      }
      planned.push({
        _id: new ObjectId(template._id), task: task._id, actor: task.createdBy,
        eventType: creation, field: null, oldValue: null, newValue: task.title,
        commentBody: null, metadata: row.proposedEvent.metadata, createdAt: task.createdAt,
      })
    }
    review.push(row)
  }

  const planDigest = createHash('sha256').update(JSON.stringify([db.databaseName, review])).digest('hex')
  const present = review.filter((row) => row.present)
  const missing = present.filter((row) => row.creationEvents.length === 0)
  return {
    planned,
    report: {
      database: db.databaseName, planDigest,
      existingCanonicalTasks: present.length, absentCanonicalTasks: review.length - present.length,
      withCreation: present.length - missing.length, missingCreation: missing.length,
      duplicateCreation: present.filter((row) => row.creationEvents.length > 1).length,
      eligible: planned.length, skippedMissing: missing.length - planned.length,
      review,
    },
  }
}

export async function repairDemoHistory(client, options) {
  const { database, apply, expectedPlan } = validateOptions(options)
  const db = client.db()
  requireCondition(db.databaseName === database, 'Connected database does not match the selected target.')
  const manifest = await buildDemoSeedPayload()
  if (!apply) {
    const { report } = await audit(db, manifest, undefined)
    return { mode: 'dry-run', ...report, inserted: 0 }
  }

  return client.withSession((session) => session.withTransaction(async () => {
    const { report, planned } = await audit(db, manifest, session)
    requireCondition(report.planDigest === expectedPlan, 'Dry-run plan changed. Review a fresh plan before applying.')
    if (planned.length === 0) return { mode: 'apply', ...report, inserted: 0 }
    const reconstructedAt = new Date()
    const docs = await Promise.all(planned.map(async (event) => {
      const doc = new TaskEvent({
        ...event, metadata: { ...event.metadata, reconstructedAt },
      })
      await doc.validate()
      return doc.toObject({ transform: false })
    }))
    const inserted = await db.collection(TaskEvent.collection.name).insertMany(docs, { session, ordered: true })
    return { mode: 'apply', ...report, inserted: inserted.insertedCount }
  }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } }))
}

async function main() {
  let client
  try {
    const options = repairOptions(process.argv.slice(2))
    const uri = (options.database === 'taskflow'
      ? process.env.MONGODB_URI
      : process.env.TEST_MONGODB_URI)?.trim()
    requireCondition(uri && describeSafeMongoTarget(uri).database === options.database,
      'The selected environment URI must include the exact database name.')
    requireCondition(!/[?&](?:tlsallowinvalidcertificates|tlsallowinvalidhostnames|tlsinsecure)=/i.test(uri),
      'TLS bypass options are not allowed.')
    client = new mongoose.mongo.MongoClient(uri, { tls: true, serverSelectionTimeoutMS: 12000 })
    await client.connect()
    console.log(JSON.stringify(await repairDemoHistory(client, options), null, 2))
  } catch (error) {
    const detail = error instanceof RepairGuardError ? error.message : 'Check arguments, Atlas access and connection permissions.'
    console.error('Demo history repair stopped. ' + detail)
    process.exitCode = 1
  } finally {
    await client?.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
