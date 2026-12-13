import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import mongoose from 'mongoose'
import request from 'supertest'
import '../src/config/env.js'
import { createApp } from '../src/app.js'
import {
  connectDatabase,
  describeSafeMongoTarget,
  disconnectDatabase,
} from '../src/config/db.js'
import {
  TASK_EVENT_TYPES,
  TASK_PRIORITIES,
  TASK_STATUSES,
} from '../src/constants/domainConstants.js'
import { Project, Task, TaskEvent, User } from '../src/models/index.js'
import {
  DEMO_ACCOUNT_DIRECTORY,
  SEED_PROJECT_IDS,
  SEED_TASK_IDS,
  SEED_USER_IDS,
} from '../src/seeds/demoSeedData.js'
import { seedDemoDatabase } from '../src/seeds/seedDatabase.js'
import {
  createTask as createTaskService,
  updateTask as updateTaskService,
} from '../src/services/taskService.js'

const EXPECTED_ISOLATED_TEST_DB = 'taskflow_test'
const FORBIDDEN_MAIN_DB = 'taskflow'

const CANONICAL_SEED_EVENT_IDS = [
  '675700000000000000005001',
  '675700000000000000005002',
  '675700000000000000005003',
  '675700000000000000005004',
  '675700000000000000005005',
  '675700000000000000005006',
  '675700000000000000005007',
  '675700000000000000005008',
  '675700000000000000005009',
  '675700000000000000005010',
  '675700000000000000005011',
  '675700000000000000005012',
  '675700000000000000005013',
  '675700000000000000005014',
  '675700000000000000005015',
]

function resolveSafeIsolatedTestUri() {
  const testUri = String(process.env.TEST_MONGODB_URI || '').trim()
  if (!testUri) return null

  const primaryUri = String(process.env.MONGODB_URI || '').trim()
  if (primaryUri && testUri === primaryUri) {
    throw new Error(
      'Safety abort: TEST_MONGODB_URI must never equal MONGODB_URI.',
    )
  }

  const target = describeSafeMongoTarget(testUri)
  if (
    !target.database ||
    target.database === FORBIDDEN_MAIN_DB ||
    target.database !== EXPECTED_ISOLATED_TEST_DB
  ) {
    throw new Error(
      `Safety abort: TEST_MONGODB_URI must target "${EXPECTED_ISOLATED_TEST_DB}" (got "${target.database}").`,
    )
  }

  return testUri
}

function assertConnectedToIsolatedTestDb() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    throw new Error('Expected an active Mongoose connection to taskflow_test.')
  }

  const mongooseDbName = mongoose.connection.name
  const driverDbName = mongoose.connection.db.databaseName

  if (
    mongooseDbName === FORBIDDEN_MAIN_DB ||
    driverDbName === FORBIDDEN_MAIN_DB ||
    mongooseDbName !== EXPECTED_ISOLATED_TEST_DB ||
    driverDbName !== EXPECTED_ISOLATED_TEST_DB
  ) {
    throw new Error(
      `Safety abort: Live connection resolved to "${driverDbName || mongooseDbName}" instead of "${EXPECTED_ISOLATED_TEST_DB}".`,
    )
  }
}

async function cleanupPhase10TestFixtures() {
  assertConnectedToIsolatedTestDb()

  const projectObjectIds = Object.values(SEED_PROJECT_IDS).map(
    (id) => new mongoose.Types.ObjectId(id),
  )
  const seedTaskObjectIds = Object.values(SEED_TASK_IDS).map(
    (id) => new mongoose.Types.ObjectId(id),
  )
  const seedEventObjectIds = CANONICAL_SEED_EVENT_IDS.map(
    (id) => new mongoose.Types.ObjectId(id),
  )
  const seedUserObjectIds = Object.values(SEED_USER_IDS).map(
    (id) => new mongoose.Types.ObjectId(id),
  )
  const seedEmails = DEMO_ACCOUNT_DIRECTORY.map((u) => u.email)

  // Find all tasks belonging to the 4 seeded test projects in taskflow_test so their events are cleaned too
  const projectTasks = await Task.find({
    project: { $in: projectObjectIds },
  })
    .select('_id')
    .lean()
  const allTaskIds = [
    ...seedTaskObjectIds,
    ...projectTasks.map((t) => t._id),
  ]

  await TaskEvent.collection.deleteMany({
    $or: [
      { _id: { $in: seedEventObjectIds } },
      { task: { $in: allTaskIds } },
    ],
  })

  await Task.deleteMany({
    $or: [
      { _id: { $in: allTaskIds } },
      { project: { $in: projectObjectIds } },
    ],
  })

  await Project.deleteMany({
    $or: [
      { _id: { $in: projectObjectIds } },
      { key: { $in: ['FINX', 'HLTH', 'RETL', 'LEGC'] } },
    ],
  })

  await User.deleteMany({
    $or: [
      { _id: { $in: seedUserObjectIds } },
      { email: { $in: seedEmails } },
    ],
  })
}

const isolatedTestUri = resolveSafeIsolatedTestUri()

describe(
  'Phase 10 Real Task Management APIs, Strict Lifecycle, Dependencies, Assignees & Immutable Timeline Suite',
  {
    timeout: 65000,
    skip: !isolatedTestUri
      ? 'Pending TEST_MONGODB_URI configuration (isolated taskflow_test DB required).'
      : false,
  },
  () => {
    const app = createApp({ clientOrigins: ['http://localhost:5173'] })

    let managerToken = ''
    let priyaToken = ''
    let marcusToken = ''
    let managerUser = null
    let finx7TaskId = ''
    let finx8TaskId = ''

    before(
      async () => {
        await connectDatabase(isolatedTestUri, {
          silent: true,
          serverSelectionTimeoutMS: 10000,
          connectTimeoutMS: 10000,
          socketTimeoutMS: 25000,
        })

        try {
          assertConnectedToIsolatedTestDb()
          await cleanupPhase10TestFixtures()
          await seedDemoDatabase()

          const [mgrLogin, priyaLogin, marcusLogin] = await Promise.all([
            request(app).post('/api/auth/login').send({
              email: 'manager@taskflow.demo',
              password: 'DemoManager!26',
            }),
            request(app).post('/api/auth/login').send({
              email: 'member@taskflow.demo',
              password: 'DemoMember!26',
            }),
            request(app).post('/api/auth/login').send({
              email: 'marcus@taskflow.demo',
              password: 'DemoMember!26',
            }),
          ])

          managerToken = mgrLogin.body.token
          managerUser = mgrLogin.body.user
          priyaToken = priyaLogin.body.token
          marcusToken = marcusLogin.body.token
        } catch (setupError) {
          await disconnectDatabase().catch(() => {})
          throw setupError
        }
      },
      { timeout: 30000 },
    )

    after(
      async () => {
        try {
          if (mongoose.connection.readyState === 1) {
            assertConnectedToIsolatedTestDb()
            await cleanupPhase10TestFixtures()
          }
        } finally {
          await disconnectDatabase()
        }
      },
      { timeout: 25000 },
    )

    it(
      '1–8 & 31. supports manager and member task creation in Backlog, concurrency-safe unique task keys, validation/auth guards, cross-project 403 blocking, project task listing, detail retrieval, and initial timeline events',
      { timeout: 20000 },
      async () => {
        assertConnectedToIsolatedTestDb()

        // 5. Unauthenticated requests rejected with 401
        assert.equal(
          (
            await request(app).get(
              `/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/tasks`,
            )
          ).status,
          401,
        )
        assert.equal((await request(app).get('/api/tasks/my')).status, 401)

        // 1. Manager creates FINX-7 with multiple assignees and multiple blockers
        const mgrCreateRes = await request(app)
          .post(`/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/tasks`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            project: SEED_PROJECT_IDS.FINX_ACTIVE,
            title: '  Implement statement PDF watermark  ',
            description: '  Stamp account ID and export timestamp.  ',
            priority: TASK_PRIORITIES.HIGH,
            dueDate: '2026-12-22',
            assignees: [
              SEED_USER_IDS.PRIYA_MEMBER,
              SEED_USER_IDS.MARCUS_MEMBER,
            ],
            blockedBy: [SEED_TASK_IDS.FINX_1, SEED_TASK_IDS.FINX_2],
          })

        assert.equal(mgrCreateRes.status, 201)
        const finx7 = mgrCreateRes.body.task
        finx7TaskId = finx7._id
        assert.equal(finx7.taskKey, 'FINX-7')
        assert.equal(finx7.status, TASK_STATUSES.BACKLOG)
        assert.equal(finx7.title, 'Implement statement PDF watermark')
        assert.equal(finx7.assignees.length, 2)
        assert.equal(finx7.blockedBy.length, 2)
        assert.equal(finx7.unfinishedBlockers.length, 1) // FINX-2 is In Progress, FINX-1 is Done

        // 31. Verify initial immutable creation, assignment, and dependency events
        const finx7Timeline = await request(app)
          .get(`/api/tasks/${finx7TaskId}/timeline`)
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(finx7Timeline.status, 200)
        assert.equal(finx7Timeline.body.events.length, 5)
        assert.equal(
          finx7Timeline.body.events[0].eventType,
          TASK_EVENT_TYPES.TASK_CREATED,
        )
        assert.equal(
          finx7Timeline.body.events.filter(
            (e) => e.eventType === TASK_EVENT_TYPES.ASSIGNED,
          ).length,
          2,
        )
        assert.equal(
          finx7Timeline.body.events.filter(
            (e) => e.eventType === TASK_EVENT_TYPES.DEPENDENCY_ADDED,
          ).length,
          2,
        )

        // Frontend alias `/activity` returns identical events
        const finx7Activity = await request(app)
          .get(`/api/tasks/${finx7TaskId}/activity`)
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(finx7Activity.status, 200)
        assert.equal(finx7Activity.body.events.length, 5)

        // 2. Project member Priya creates FINX-8 in accessible active project FINX
        const memCreateRes = await request(app)
          .post(`/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/tasks`)
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({
            title: 'Add webhook dead-letter replay action',
            priority: TASK_PRIORITIES.MEDIUM,
          })
        assert.equal(memCreateRes.status, 201)
        finx8TaskId = memCreateRes.body.task._id
        assert.equal(memCreateRes.body.task.taskKey, 'FINX-8')
        assert.equal(memCreateRes.body.task.status, TASK_STATUSES.BACKLOG)
        assert.equal(
          memCreateRes.body.task.createdBy,
          SEED_USER_IDS.PRIYA_MEMBER,
        )

        // 3. Concurrency-safe unique task key generation (4 parallel creates on HLTH -> HLTH-5..HLTH-8)
        const parallelResponses = await Promise.all(
          [1, 2, 3, 4].map((idx) =>
            request(app)
              .post(`/api/projects/${SEED_PROJECT_IDS.HLTH_ACTIVE}/tasks`)
              .set('Authorization', `Bearer ${managerToken}`)
              .send({
                title: `Concurrent FHIR validation check #${idx}`,
                priority: TASK_PRIORITIES.LOW,
              }),
          ),
        )
        for (const res of parallelResponses) {
          assert.equal(res.status, 201)
        }
        const allocatedKeys = parallelResponses
          .map((res) => res.body.task.taskKey)
          .sort()
        assert.deepEqual(allocatedKeys, [
          'HLTH-5',
          'HLTH-6',
          'HLTH-7',
          'HLTH-8',
        ])

        // 4. Invalid task inputs rejected with 400 (whitespace title, bad priority, impossible calendar date, non-Backlog status, actor injection)
        assert.equal(
          (
            await request(app)
              .post(`/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/tasks`)
              .set('Authorization', `Bearer ${managerToken}`)
              .send({ title: '   ' })
          ).status,
          400,
        )
        assert.equal(
          (
            await request(app)
              .post(`/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/tasks`)
              .set('Authorization', `Bearer ${managerToken}`)
              .send({ title: 'Bad Priority', priority: 'critical' })
          ).status,
          400,
        )
        assert.equal(
          (
            await request(app)
              .post(`/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/tasks`)
              .set('Authorization', `Bearer ${managerToken}`)
              .send({ title: 'Impossible Feb 30', dueDate: '2026-02-30' })
          ).status,
          400,
        )
        assert.equal(
          (
            await request(app)
              .post(`/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/tasks`)
              .set('Authorization', `Bearer ${managerToken}`)
              .send({ title: 'Status Override', status: TASK_STATUSES.DONE })
          ).status,
          400,
        )
        assert.equal(
          (
            await request(app)
              .post(`/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/tasks`)
              .set('Authorization', `Bearer ${priyaToken}`)
              .send({
                title: 'Actor Impersonation',
                createdBy: SEED_USER_IDS.AARAV_MANAGER,
              })
          ).status,
          400,
        )

        // 6. Unauthorized cross-project access (Priya is NOT a member of RETL) -> 403 across all endpoints
        assert.equal(
          (
            await request(app)
              .get(`/api/projects/${SEED_PROJECT_IDS.RETL_ACTIVE}/tasks`)
              .set('Authorization', `Bearer ${priyaToken}`)
          ).status,
          403,
        )
        assert.equal(
          (
            await request(app)
              .post(`/api/projects/${SEED_PROJECT_IDS.RETL_ACTIVE}/tasks`)
              .set('Authorization', `Bearer ${priyaToken}`)
              .send({ title: 'Unauthorized RETL Task' })
          ).status,
          403,
        )
        assert.equal(
          (
            await request(app)
              .get(`/api/tasks/${SEED_TASK_IDS.RETL_1}`)
              .set('Authorization', `Bearer ${priyaToken}`)
          ).status,
          403,
        )
        assert.equal(
          (
            await request(app)
              .patch(`/api/tasks/${SEED_TASK_IDS.RETL_1}`)
              .set('Authorization', `Bearer ${priyaToken}`)
              .send({ title: 'Cross-project edit' })
          ).status,
          403,
        )
        assert.equal(
          (
            await request(app)
              .get(`/api/tasks/${SEED_TASK_IDS.RETL_1}/timeline`)
              .set('Authorization', `Bearer ${priyaToken}`)
          ).status,
          403,
        )

        // 7 & 8. Project task listing and task detail retrieval
        const finxList = await request(app)
          .get(`/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/tasks`)
          .set('Authorization', `Bearer ${priyaToken}`)
        assert.equal(finxList.status, 200)
        assert.equal(finxList.body.tasks.length, 8) // 6 seeded + FINX-7 + FINX-8

        const finx7Detail = await request(app)
          .get(`/api/tasks/${finx7TaskId}`)
          .set('Authorization', `Bearer ${priyaToken}`)
        assert.equal(finx7Detail.status, 200)
        assert.equal(finx7Detail.body.task.taskKey, 'FINX-7')
        assert.equal(finx7Detail.body.task.projectDetails.key, 'FINX')
      },
    )

    it(
      '9, 10, 31, 35 & 36. updates task fields with old/new timeline diffs, increments dueDateRevision & clears alertDismissals on dueDate change, suppresses no-op updates, and rejects protected/impersonated fields',
      { timeout: 15000 },
      async () => {
        assertConnectedToIsolatedTestDb()

        // FINX-3 starts with 1 alertDismissal (by Priya) and dueDateRevision = 0
        const finx3Before = await request(app)
          .get(`/api/tasks/${SEED_TASK_IDS.FINX_3}`)
          .set('Authorization', `Bearer ${priyaToken}`)
        assert.equal(finx3Before.body.task.alertDismissals.length, 1)
        assert.equal(finx3Before.body.task.dueDateRevision, 0)

        const eventsBefore = (
          await request(app)
            .get(`/api/tasks/${SEED_TASK_IDS.FINX_3}/timeline`)
            .set('Authorization', `Bearer ${priyaToken}`)
        ).body.events.length

        // 9 & 35. Valid field update changing title, priority, and dueDate
        const patchRes = await request(app)
          .patch(`/api/tasks/${SEED_TASK_IDS.FINX_3}`)
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({
            title: 'Integrate signed KYC verification webhook v2',
            priority: TASK_PRIORITIES.URGENT,
            dueDate: '2026-12-24',
          })
        assert.equal(patchRes.status, 200)
        assert.equal(
          patchRes.body.task.title,
          'Integrate signed KYC verification webhook v2',
        )
        assert.equal(patchRes.body.task.priority, TASK_PRIORITIES.URGENT)
        assert.equal(patchRes.body.task.dueDateRevision, 1)
        assert.equal(patchRes.body.task.alertDismissals.length, 0)

        const eventsAfterEdit = (
          await request(app)
            .get(`/api/tasks/${SEED_TASK_IDS.FINX_3}/timeline`)
            .set('Authorization', `Bearer ${priyaToken}`)
        ).body.events
        assert.equal(eventsAfterEdit.length, eventsBefore + 3)
        const dueEvent = eventsAfterEdit.find(
          (e) =>
            e.eventType === TASK_EVENT_TYPES.FIELD_CHANGED &&
            e.field === 'dueDate',
        )
        assert.ok(dueEvent)
        assert.equal(dueEvent.oldValue, finx3Before.body.task.dueDate)
        assert.equal(dueEvent.newValue, '2026-12-24T18:00:00.000Z')
        assert.equal(dueEvent.actor, SEED_USER_IDS.PRIYA_MEMBER)

        // 36. No-op update with identical values creates 0 new events and does NOT increment dueDateRevision
        const noopRes = await request(app)
          .patch(`/api/tasks/${SEED_TASK_IDS.FINX_3}`)
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({
            title: 'Integrate signed KYC verification webhook v2',
            priority: TASK_PRIORITIES.URGENT,
            dueDate: '2026-12-24',
          })
        assert.equal(noopRes.status, 200)
        assert.equal(noopRes.body.task.dueDateRevision, 1)

        const eventsAfterNoop = (
          await request(app)
            .get(`/api/tasks/${SEED_TASK_IDS.FINX_3}/timeline`)
            .set('Authorization', `Bearer ${priyaToken}`)
        ).body.events
        assert.equal(eventsAfterNoop.length, eventsAfterEdit.length)

        // Clearing optional dueDate (dueDate: null) increments dueDateRevision 1 -> 2
        const clearDueRes = await request(app)
          .patch(`/api/tasks/${SEED_TASK_IDS.FINX_3}`)
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({ dueDate: null })
        assert.equal(clearDueRes.status, 200)
        assert.equal(clearDueRes.body.task.dueDate, null)
        assert.equal(clearDueRes.body.task.dueDateRevision, 2)

        // 10. Protected-field & lifecycle-bypass attempts rejected with 400
        for (const forbiddenBody of [
          { status: TASK_STATUSES.DONE },
          { blockedFromStatus: TASK_STATUSES.IN_REVIEW },
          { project: SEED_PROJECT_IDS.HLTH_ACTIVE },
          { taskKey: 'FINX-999' },
          { completedAt: new Date().toISOString() },
          { dueDateRevision: 99 },
          { alertDismissals: [] },
          { isDeleted: true },
          { actor: SEED_USER_IDS.AARAV_MANAGER },
        ]) {
          const rejected = await request(app)
            .patch(`/api/tasks/${SEED_TASK_IDS.FINX_3}`)
            .set('Authorization', `Bearer ${priyaToken}`)
            .send(forbiddenBody)
          assert.equal(rejected.status, 400)
        }
      },
    )

    it(
      '11–20. enforces strict task lifecycle transitions, exact Blocked origin restoration, wrong-unblock rejection, blocker completion checks, and Done reopening',
      { timeout: 20000 },
      async () => {
        assertConnectedToIsolatedTestDb()

        // Use FINX-8 (currently in Backlog, no blockers) for full lifecycle traversal
        // 12. Illegal jumps from Backlog rejected (Backlog -> Done, Backlog -> Blocked, Backlog -> In Review)
        for (const illegalFromBacklog of [
          TASK_STATUSES.DONE,
          TASK_STATUSES.BLOCKED,
          TASK_STATUSES.IN_REVIEW,
        ]) {
          const res = await request(app)
            .patch(`/api/tasks/${finx8TaskId}/status`)
            .set('Authorization', `Bearer ${priyaToken}`)
            .send({ status: illegalFromBacklog })
          assert.equal(res.status, 400)
          assert.equal(res.body.error.code, 'ILLEGAL_STATUS_TRANSITION')
        }

        // 11. Backlog -> In Progress
        const toInProg = await request(app)
          .patch(`/api/tasks/${finx8TaskId}/status`)
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({ status: TASK_STATUSES.IN_PROGRESS })
        assert.equal(toInProg.status, 200)
        assert.equal(toInProg.body.task.status, TASK_STATUSES.IN_PROGRESS)

        // Illegal jump In Progress -> Done rejected
        assert.equal(
          (
            await request(app)
              .patch(`/api/tasks/${finx8TaskId}/status`)
              .set('Authorization', `Bearer ${priyaToken}`)
              .send({ status: TASK_STATUSES.DONE })
          ).status,
          400,
        )

        // 13. Blocking from In Progress stores blockedFromStatus = 'In Progress'
        const blockFromProg = await request(app)
          .patch(`/api/tasks/${finx8TaskId}/status`)
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({ status: TASK_STATUSES.BLOCKED })
        assert.equal(blockFromProg.status, 200)
        assert.equal(blockFromProg.body.task.status, TASK_STATUSES.BLOCKED)
        assert.equal(
          blockFromProg.body.task.blockedFromStatus,
          TASK_STATUSES.IN_PROGRESS,
        )

        // 17. Unblocking into wrong status (Blocked -> In Review or Done) rejected!
        const wrongUnblock1 = await request(app)
          .patch(`/api/tasks/${finx8TaskId}/status`)
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({ status: TASK_STATUSES.IN_REVIEW })
        assert.equal(wrongUnblock1.status, 400)
        assert.equal(wrongUnblock1.body.error.code, 'ILLEGAL_STATUS_TRANSITION')

        // Client manipulation of blockedFromStatus in status endpoint rejected!
        assert.equal(
          (
            await request(app)
              .patch(`/api/tasks/${finx8TaskId}/status`)
              .set('Authorization', `Bearer ${priyaToken}`)
              .send({
                status: TASK_STATUSES.IN_REVIEW,
                blockedFromStatus: TASK_STATUSES.IN_REVIEW,
              })
          ).status,
          400,
        )

        // 14. Unblocking restores exact previous status ('In Progress') and clears blockedFromStatus
        const unblockToProg = await request(app)
          .patch(`/api/tasks/${finx8TaskId}/status`)
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({ status: TASK_STATUSES.IN_PROGRESS })
        assert.equal(unblockToProg.status, 200)
        assert.equal(unblockToProg.body.task.status, TASK_STATUSES.IN_PROGRESS)
        assert.equal(unblockToProg.body.task.blockedFromStatus, null)

        // 11. In Progress -> In Review
        const toReview = await request(app)
          .patch(`/api/tasks/${finx8TaskId}/status`)
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({ status: TASK_STATUSES.IN_REVIEW })
        assert.equal(toReview.status, 200)
        assert.equal(toReview.body.task.status, TASK_STATUSES.IN_REVIEW)

        // 15. Blocking from In Review stores blockedFromStatus = 'In Review'
        const blockFromRev = await request(app)
          .patch(`/api/tasks/${finx8TaskId}/status`)
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({ status: TASK_STATUSES.BLOCKED })
        assert.equal(blockFromRev.status, 200)
        assert.equal(
          blockFromRev.body.task.blockedFromStatus,
          TASK_STATUSES.IN_REVIEW,
        )

        // 17. Unblocking into wrong status (Blocked -> In Progress) rejected when blocked from In Review!
        assert.equal(
          (
            await request(app)
              .patch(`/api/tasks/${finx8TaskId}/status`)
              .set('Authorization', `Bearer ${priyaToken}`)
              .send({ status: TASK_STATUSES.IN_PROGRESS })
          ).status,
          400,
        )

        // 16. Unblocking restores exact 'In Review' and clears blockedFromStatus
        const unblockToRev = await request(app)
          .patch(`/api/tasks/${finx8TaskId}/status`)
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({ status: TASK_STATUSES.IN_REVIEW })
        assert.equal(unblockToRev.status, 200)
        assert.equal(unblockToRev.body.task.status, TASK_STATUSES.IN_REVIEW)
        assert.equal(unblockToRev.body.task.blockedFromStatus, null)

        // 18. Link unfinished blocker FINX-2 (`In Progress`) to FINX-8 -> completion MUST be rejected!
        await request(app)
          .post(`/api/tasks/${finx8TaskId}/dependencies`)
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({ blockerTaskId: SEED_TASK_IDS.FINX_2 })

        const blockedDoneAttempt = await request(app)
          .patch(`/api/tasks/${finx8TaskId}/status`)
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({ status: TASK_STATUSES.DONE })
        assert.equal(blockedDoneAttempt.status, 409)
        assert.equal(
          blockedDoneAttempt.body.error.code,
          'UNFINISHED_DEPENDENCIES',
        )
        assert.match(blockedDoneAttempt.body.message, /FINX-2/)

        // 19. Remove unfinished FINX-2 dependency and link completed FINX-1 (`Done`) -> completion SUCCEEDS and sets completedAt!
        await request(app)
          .delete(
            `/api/tasks/${finx8TaskId}/dependencies/${SEED_TASK_IDS.FINX_2}`,
          )
          .set('Authorization', `Bearer ${priyaToken}`)
        await request(app)
          .post(`/api/tasks/${finx8TaskId}/dependencies`)
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({ blockerTaskId: SEED_TASK_IDS.FINX_1 })

        const completeRes = await request(app)
          .patch(`/api/tasks/${finx8TaskId}/status`)
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({ status: TASK_STATUSES.DONE })
        assert.equal(completeRes.status, 200)
        assert.equal(completeRes.body.task.status, TASK_STATUSES.DONE)
        assert.ok(completeRes.body.task.completedAt)

        // Done -> Blocked is illegal (400)
        assert.equal(
          (
            await request(app)
              .patch(`/api/tasks/${finx8TaskId}/status`)
              .set('Authorization', `Bearer ${priyaToken}`)
              .send({ status: TASK_STATUSES.BLOCKED })
          ).status,
          400,
        )

        // 20. Reopen Done -> In Progress clears completedAt
        const reopenRes = await request(app)
          .patch(`/api/tasks/${finx8TaskId}/status`)
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({ status: TASK_STATUSES.IN_PROGRESS })
        assert.equal(reopenRes.status, 200)
        assert.equal(reopenRes.body.task.status, TASK_STATUSES.IN_PROGRESS)
        assert.equal(reopenRes.body.task.completedAt, null)
      },
    )

    it(
      '21–27 & 32. validates multiple assignees & My Tasks scoping, rejects non-project/duplicate assignees, validates same-project dependencies, rejects cross-project/self/reciprocal dependencies, and logs assignment events',
      { timeout: 20000 },
      async () => {
        assertConnectedToIsolatedTestDb()

        // 21 & 32. Assign Priya and Marcus to FINX-8, then unassign Marcus preserving Priya
        const assignRes = await request(app)
          .post(`/api/tasks/${finx8TaskId}/assignees`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            userIds: [
              SEED_USER_IDS.PRIYA_MEMBER,
              SEED_USER_IDS.MARCUS_MEMBER,
            ],
          })
        assert.equal(assignRes.status, 200)
        assert.equal(assignRes.body.task.assignees.length, 2)

        // 23. Duplicate assignment rejected (409 on POST /assignees; 400 on duplicate IDs in PATCH)
        assert.equal(
          (
            await request(app)
              .post(`/api/tasks/${finx8TaskId}/assignees`)
              .set('Authorization', `Bearer ${managerToken}`)
              .send({ userIds: [SEED_USER_IDS.PRIYA_MEMBER] })
          ).status,
          409,
        )
        assert.equal(
          (
            await request(app)
              .patch(`/api/tasks/${finx8TaskId}`)
              .set('Authorization', `Bearer ${managerToken}`)
              .send({
                assignees: [
                  SEED_USER_IDS.PRIYA_MEMBER,
                  SEED_USER_IDS.PRIYA_MEMBER,
                ],
              })
          ).status,
          400,
        )

        // 22. Non-project member assignment rejected (Sofia Chen is NOT in FINX)
        const nonProjectAssign = await request(app)
          .post(`/api/tasks/${finx8TaskId}/assignees`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({ userIds: [SEED_USER_IDS.SOFIA_MEMBER] })
        assert.equal(nonProjectAssign.status, 400)
        assert.equal(
          nonProjectAssign.body.error.code,
          'ASSIGNEE_NOT_IN_PROJECT',
        )

        // Unassign Marcus while preserving Priya
        const unassignRes = await request(app)
          .delete(
            `/api/tasks/${finx8TaskId}/assignees/${SEED_USER_IDS.MARCUS_MEMBER}`,
          )
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(unassignRes.status, 200)
        assert.deepEqual(unassignRes.body.task.assignees, [
          SEED_USER_IDS.PRIYA_MEMBER,
        ])

        const timelineAfterAssign = (
          await request(app)
            .get(`/api/tasks/${finx8TaskId}/timeline`)
            .set('Authorization', `Bearer ${managerToken}`)
        ).body.events
        assert.ok(
          timelineAfterAssign.some(
            (e) =>
              e.eventType === TASK_EVENT_TYPES.ASSIGNED &&
              e.newValue === SEED_USER_IDS.PRIYA_MEMBER &&
              e.targetUserDetails?.email === 'member@taskflow.demo',
          ),
        )
        assert.ok(
          timelineAfterAssign.some(
            (e) =>
              e.eventType === TASK_EVENT_TYPES.UNASSIGNED &&
              e.oldValue === SEED_USER_IDS.MARCUS_MEMBER,
          ),
        )

        // 24, 25 & 26. Dependency validation: multiple same-project blockers valid; cross-project, self, duplicate, and direct reciprocal rejected
        const multiDepRes = await request(app)
          .patch(`/api/tasks/${finx8TaskId}`)
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({
            blockedBy: [SEED_TASK_IDS.FINX_1, SEED_TASK_IDS.FINX_6],
          })
        assert.equal(multiDepRes.status, 200)
        assert.equal(multiDepRes.body.task.blockedBy.length, 2)

        // Cross-project dependency (HLTH-1 on FINX-8) rejected
        const crossProjDep = await request(app)
          .post(`/api/tasks/${finx8TaskId}/dependencies`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({ blockerTaskId: SEED_TASK_IDS.HLTH_1 })
        assert.equal(crossProjDep.status, 400)
        assert.equal(
          crossProjDep.body.error.code,
          'CROSS_PROJECT_DEPENDENCY',
        )

        // Self-dependency rejected
        const selfDep = await request(app)
          .post(`/api/tasks/${finx8TaskId}/dependencies`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({ blockerTaskId: finx8TaskId })
        assert.equal(selfDep.status, 400)
        assert.equal(selfDep.body.error.code, 'SELF_DEPENDENCY')

        // Direct reciprocal dependency: FINX-3 already depends on FINX-2 -> FINX-2 attempting to depend on FINX-3 rejected!
        const reciprocalDep = await request(app)
          .post(`/api/tasks/${SEED_TASK_IDS.FINX_2}/dependencies`)
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({ blockerTaskId: SEED_TASK_IDS.FINX_3 })
        assert.equal(reciprocalDep.status, 400)
        assert.equal(
          reciprocalDep.body.error.code,
          'RECIPROCAL_DEPENDENCY',
        )

        // 27. My Tasks scoped strictly to authenticated user across active projects (archived LEGC-2 excluded!)
        const priyaMyTasks = await request(app)
          .get('/api/tasks/my')
          .set('Authorization', `Bearer ${priyaToken}`)
        assert.equal(priyaMyTasks.status, 200)
        assert.ok(
          priyaMyTasks.body.tasks.every((t) =>
            t.assignees.includes(SEED_USER_IDS.PRIYA_MEMBER),
          ),
        )
        assert.ok(
          !priyaMyTasks.body.tasks.some((t) => t.taskKey.startsWith('LEGC-')),
        )
        assert.ok(
          priyaMyTasks.body.tasks.some((t) => t.taskKey === 'FINX-8'),
        )

        // Client-supplied userId query override rejected on /api/tasks/my
        const impersonatedMyTasks = await request(app)
          .get(`/api/tasks/my?userId=${SEED_USER_IDS.MARCUS_MEMBER}`)
          .set('Authorization', `Bearer ${priyaToken}`)
        assert.equal(impersonatedMyTasks.status, 400)
        assert.equal(
          impersonatedMyTasks.body.error.code,
          'UNSUPPORTED_QUERY_PARAM',
        )
      },
    )

    it(
      '28–30, 33, 34, 37 & 38. enforces manager-only soft deletion, active-blocker deletion conflict, archived-project read-only rules, immutable comments/timelines, membership-removal task access revocation, and transaction rollback',
      { timeout: 25000 },
      async () => {
        assertConnectedToIsolatedTestDb()

        // 33 & 34. Append-only comments + timeline immutability
        assert.equal(
          (
            await request(app)
              .post(`/api/tasks/${finx8TaskId}/comments`)
              .set('Authorization', `Bearer ${priyaToken}`)
              .send({ commentBody: '    ' })
          ).status,
          400,
        )

        const commentRes = await request(app)
          .post(`/api/tasks/${finx8TaskId}/comments`)
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({
            commentBody:
              '  Verified dead-letter replay idempotency key handling.  ',
          })
        assert.equal(commentRes.status, 201)
        assert.equal(
          commentRes.body.event.commentBody,
          'Verified dead-letter replay idempotency key handling.',
        )
        assert.equal(
          commentRes.body.event.actor,
          SEED_USER_IDS.PRIYA_MEMBER,
        )

        // No edit or delete endpoints exist on timeline/comments even for Managers (404), and DB model blocks mutations (403)
        assert.equal(
          (
            await request(app)
              .delete(
                `/api/tasks/${finx8TaskId}/comments/${commentRes.body.event._id}`,
              )
              .set('Authorization', `Bearer ${managerToken}`)
          ).status,
          404,
        )
        assert.equal(
          (
            await request(app)
              .patch(`/api/tasks/${finx8TaskId}/timeline`)
              .set('Authorization', `Bearer ${managerToken}`)
              .send({ commentBody: 'Rewrite' })
          ).status,
          404,
        )
        await assert.rejects(
          () =>
            TaskEvent.updateOne(
              { _id: commentRes.body.event._id },
              { commentBody: 'Tampered' },
            ),
          /immutable/i,
        )
        await assert.rejects(
          () => TaskEvent.deleteOne({ _id: commentRes.body.event._id }),
          /immutable/i,
        )

        // 28 & 29. Member deletion rejected (403); deleting FINX-2 while FINX-3 & FINX-7 depend on it rejected with 409
        assert.equal(
          (
            await request(app)
              .delete(`/api/tasks/${finx8TaskId}`)
              .set('Authorization', `Bearer ${priyaToken}`)
          ).status,
          403,
        )

        const deleteBlockerRes = await request(app)
          .delete(`/api/tasks/${SEED_TASK_IDS.FINX_2}`)
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(deleteBlockerRes.status, 409)
        assert.equal(
          deleteBlockerRes.body.error.code,
          'ACTIVE_DEPENDENTS_EXIST',
        )
        assert.match(deleteBlockerRes.body.message, /FINX-3/)

        // Manager soft-deletes FINX-8 (no active tasks depend on FINX-8) -> excluded from active lists while preserving timeline
        const deleteFinx8Res = await request(app)
          .delete(`/api/tasks/${finx8TaskId}`)
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(deleteFinx8Res.status, 200)
        assert.equal(deleteFinx8Res.body.task.isDeleted, true)
        assert.equal(
          deleteFinx8Res.body.task.deletedBy,
          SEED_USER_IDS.AARAV_MANAGER,
        )

        const finxTasksAfterDelete = await request(app)
          .get(`/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/tasks`)
          .set('Authorization', `Bearer ${managerToken}`)
        assert.ok(
          !finxTasksAfterDelete.body.tasks.some(
            (t) => t._id === finx8TaskId,
          ),
        )

        // Next created task in FINX gets FINX-9 (never reuses deleted FINX-8)
        const finx9Res = await request(app)
          .post(`/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/tasks`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({ title: 'Verify non-reused sequence key after delete' })
        assert.equal(finx9Res.status, 201)
        assert.equal(finx9Res.body.task.taskKey, 'FINX-9')

        // Preserved audit timeline on deleted FINX-8 includes task_deleted event
        const deletedTimeline = await request(app)
          .get(`/api/tasks/${finx8TaskId}/timeline`)
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(deletedTimeline.status, 200)
        assert.equal(
          deletedTimeline.body.events[deletedTimeline.body.events.length - 1]
            .eventType,
          TASK_EVENT_TYPES.TASK_DELETED,
        )

        // 30. Archived project (LEGC) rejects all task mutations while keeping tasks/timelines readable
        assert.equal(
          (
            await request(app)
              .post(`/api/projects/${SEED_PROJECT_IDS.LEGC_ARCHIVED}/tasks`)
              .set('Authorization', `Bearer ${managerToken}`)
              .send({ title: 'Archived Create' })
          ).status,
          400,
        )
        assert.equal(
          (
            await request(app)
              .patch(`/api/tasks/${SEED_TASK_IDS.LEGC_2}`)
              .set('Authorization', `Bearer ${managerToken}`)
              .send({ title: 'Archived Edit' })
          ).status,
          400,
        )
        assert.equal(
          (
            await request(app)
              .patch(`/api/tasks/${SEED_TASK_IDS.LEGC_2}/status`)
              .set('Authorization', `Bearer ${managerToken}`)
              .send({ status: TASK_STATUSES.IN_REVIEW })
          ).status,
          400,
        )
        assert.equal(
          (
            await request(app)
              .post(`/api/tasks/${SEED_TASK_IDS.LEGC_2}/comments`)
              .set('Authorization', `Bearer ${managerToken}`)
              .send({ commentBody: 'Archived Comment' })
          ).status,
          400,
        )
        assert.equal(
          (
            await request(app)
              .delete(`/api/tasks/${SEED_TASK_IDS.LEGC_2}`)
              .set('Authorization', `Bearer ${managerToken}`)
          ).status,
          400,
        )
        assert.equal(
          (
            await request(app)
              .get(`/api/projects/${SEED_PROJECT_IDS.LEGC_ARCHIVED}/tasks`)
              .set('Authorization', `Bearer ${priyaToken}`)
          ).status,
          200,
        )

        // 38. Transaction rollback verification: simulated failure after Task/Project write rolls back BOTH Task and taskSeq!
        const finxBeforeTxFail = await Project.findById(
          SEED_PROJECT_IDS.FINX_ACTIVE,
        ).lean()
        const finx5BeforeTxFail = await Task.findById(
          SEED_TASK_IDS.FINX_5,
        ).lean()

        await assert.rejects(
          () =>
            createTaskService(
              SEED_PROJECT_IDS.FINX_ACTIVE,
              { title: 'Must Roll Back On Event Failure' },
              managerUser,
              {
                async _afterTaskWriteHook() {
                  throw new Error('Simulated timeline write failure')
                },
              },
            ),
          /Simulated timeline write failure/,
        )

        const finxAfterCreateRollback = await Project.findById(
          SEED_PROJECT_IDS.FINX_ACTIVE,
        ).lean()
        assert.equal(
          finxAfterCreateRollback.taskSeq,
          finxBeforeTxFail.taskSeq,
        )
        const rolledBackTask = await Task.findOne({
          title: 'Must Roll Back On Event Failure',
        }).lean()
        assert.equal(rolledBackTask, null)

        await assert.rejects(
          () =>
            updateTaskService(
              SEED_TASK_IDS.FINX_5,
              { title: 'Rolled Back Title Mutation' },
              managerUser,
              {
                async _afterTaskWriteHook() {
                  throw new Error('Simulated update event failure')
                },
              },
            ),
          /Simulated update event failure/,
        )
        const finx5AfterRollback = await Task.findById(
          SEED_TASK_IDS.FINX_5,
        ).lean()
        assert.equal(finx5AfterRollback.title, finx5BeforeTxFail.title)

        // 37. Membership removal regression: removing Marcus from FINX revokes Marcus's access to FINX tasks & drops FINX from Marcus's My Tasks
        const removeMarcus = await request(app)
          .delete(
            `/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/members/${SEED_USER_IDS.MARCUS_MEMBER}`,
          )
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(removeMarcus.status, 200)

        assert.equal(
          (
            await request(app)
              .get(`/api/tasks/${SEED_TASK_IDS.FINX_2}`)
              .set('Authorization', `Bearer ${marcusToken}`)
          ).status,
          403,
        )
        const marcusMyTasks = await request(app)
          .get('/api/tasks/my')
          .set('Authorization', `Bearer ${marcusToken}`)
        assert.equal(marcusMyTasks.status, 200)
        assert.ok(
          marcusMyTasks.body.tasks.every((t) => !t.taskKey.startsWith('FINX-')),
        )
      },
    )

    it('Phase 16C scopes dependency validation for both roles on create, edit and add', async () => {
      assertConnectedToIsolatedTestDb()
      const missing = new mongoose.Types.ObjectId().toHexString()
      const restricted = SEED_TASK_IDS.RETL_1
      const accessibleForeign = SEED_TASK_IDS.HLTH_1
      const source = SEED_TASK_IDS.FINX_5
      const handlers = [
        (id) => request(app).post(`/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/tasks`)
          .send({ title: 'Dependency validation fixture', blockedBy: [id] }),
        (id) => request(app).patch(`/api/tasks/${source}`).send({ blockedBy: [id] }),
        (id) => request(app).post(`/api/tasks/${source}/dependencies`).send({ blockerTaskId: id }),
      ]
      const initialEvents = await TaskEvent.countDocuments({ task: source })
      for (const [token, visibleForeign] of [[priyaToken, accessibleForeign], [managerToken, restricted]]) {
        for (const submit of handlers) {
          const send = (id) => submit(id).set('Authorization', `Bearer ${token}`).expect(400)
          const absent = await send(missing)
          assert.equal(absent.body.error.code, 'DEPENDENCY_NOT_FOUND')
          const visible = await send(visibleForeign)
          assert.equal(visible.body.error.code, 'CROSS_PROJECT_DEPENDENCY')
          if (token === priyaToken) {
            const hidden = await send(restricted)
            assert.deepEqual(hidden.body, absent.body)
          }
        }
      }
      assert.equal(await Task.exists({ title: 'Dependency validation fixture' }), null)
      assert.equal(await TaskEvent.countDocuments({ task: source }), initialEvents)
    })

    it('Phase 16C handles mixed-case task IDs, validates dates, and keeps creation history', async () => {
      assertConnectedToIsolatedTestDb()
      const project = SEED_PROJECT_IDS.FINX_ACTIVE
      const auth = (req) => req.set('Authorization', `Bearer ${managerToken}`)
      const create = (fields) => auth(request(app).post(`/api/projects/${project}/tasks`))
        .send(fields)
      const blocker = await create({ title: 'Phase 16C casing blocker' }).expect(201)
      const blockerId = blocker.body.task._id
      const mixed = blockerId.replace(/[a-f]/g, (letter, offset) => offset % 2 ? letter : letter.toUpperCase())
      const caseVariant = mixed === blockerId ? blockerId.toUpperCase() : mixed
      assert.notEqual(caseVariant, blockerId)
      const date = '2024-02-29T14:00:00-04:00'
      const invalid = '2026-02-30T18:00:00+00:00'
      const rejectedCreate = await create({ title: 'Reject invalid calendar', dueDate: invalid }).expect(400)
      assert.equal(rejectedCreate.body.error.code, 'INVALID_DUE_DATE')
      const created = await create({ title: 'Phase 16C case fixture', blockedBy: [caseVariant], dueDate: date }).expect(201)
      const id = created.body.task._id
      assert.deepEqual(created.body.task.blockedBy, [blockerId])
      assert.equal(created.body.task.dueDate, '2024-02-29T18:00:00.000Z')
      const taskReq = () => auth(request(app).patch(`/api/tasks/${id.toUpperCase()}`))
      const invalidEdit = await taskReq().send({ dueDate: invalid }).expect(400)
      assert.equal(invalidEdit.body.error.code, 'INVALID_DUE_DATE')
      const duplicate = await taskReq().send({ blockedBy: [blockerId, caseVariant] }).expect(400)
      assert.equal(duplicate.body.error.code, 'DUPLICATE_DEPENDENCIES')
      const malformed = await taskReq().send({ blockedBy: ['z'.repeat(24)] }).expect(400)
      assert.equal(malformed.body.error.code, 'INVALID_IDENTIFIER')
      const self = await taskReq().send({ blockedBy: [id.toUpperCase()] }).expect(400)
      assert.equal(self.body.error.code, 'SELF_DEPENDENCY')
      await auth(request(app).delete(`/api/tasks/${id.toUpperCase()}/dependencies/${caseVariant}`)).expect(200)
      await auth(request(app).post(`/api/tasks/${id.toUpperCase()}/dependencies`))
        .send({ blockerTaskId: caseVariant }).expect(200)
      const activity = await auth(request(app).get(`/api/tasks/${id.toUpperCase()}/activity`)).expect(200)
      assert.equal(activity.body.events.filter(({ eventType }) => eventType === TASK_EVENT_TYPES.TASK_CREATED).length, 1)
    })
  },
)
