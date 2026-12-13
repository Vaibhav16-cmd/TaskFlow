import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import mongoose from 'mongoose'
import '../src/config/env.js'
import {
  connectDatabase,
  describeSafeMongoTarget,
  disconnectDatabase,
} from '../src/config/db.js'
import {
  ROLES,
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
  buildDemoSeedPayload,
} from '../src/seeds/demoSeedData.js'
import { seedDemoDatabase } from '../src/seeds/seedDatabase.js'
import { hashPassword, verifyPassword } from '../src/utils/passwordUtils.js'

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

/**
 * Verifies the live connected MongoDB socket is strictly attached to `taskflow_test`
 * and never `taskflow` before any test write or cleanup executes.
 */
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
      `Safety abort: Live connection resolved to "${driverDbName || mongooseDbName}" instead of "${EXPECTED_ISOLATED_TEST_DB}". Refusing to execute test mutations.`,
    )
  }
}

/**
 * Atlas-compatible, index-preserving cleanup targeting only known test fixture documents
 * inside `taskflow_test` (avoids `Db.dropDatabase()`, which fails with MongoServerError 8000
 * on Atlas standard readWrite roles and drops indexes).
 */
async function cleanupIsolatedTestFixtures(extraIds = {}) {
  assertConnectedToIsolatedTestDb()

  const toObjectIds = (ids) =>
    ids
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(String(id)))

  const eventObjectIds = toObjectIds([
    ...CANONICAL_SEED_EVENT_IDS,
    ...(extraIds.taskEvents || []),
  ])
  const taskObjectIds = toObjectIds([
    ...Object.values(SEED_TASK_IDS),
    ...(extraIds.tasks || []),
  ])
  const projectObjectIds = toObjectIds([
    ...Object.values(SEED_PROJECT_IDS),
    ...(extraIds.projects || []),
  ])
  const userObjectIds = toObjectIds([
    ...Object.values(SEED_USER_IDS),
    ...(extraIds.users || []),
  ])
  const seedEmails = DEMO_ACCOUNT_DIRECTORY.map((u) => u.email)

  // Use native collection handle for TaskEvent fixture cleanup in taskflow_test so
  // Mongoose model-level immutability hooks on TaskEvent remain 100% active and unmodified.
  await TaskEvent.collection.deleteMany({
    $or: [
      { _id: { $in: eventObjectIds } },
      { task: { $in: taskObjectIds } },
    ],
  })

  await Task.deleteMany({
    $or: [
      { _id: { $in: taskObjectIds } },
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
      { _id: { $in: userObjectIds } },
      { email: { $in: seedEmails } },
    ],
  })
}

describe(
  'Phase 8 Mongoose Models, Password Hashing, Immutability & Seed Validation Suite',
  { timeout: 20000 },
  () => {
    it('1. hashes passwords with bcrypt, rejects weak passwords, and redacts passwordHash from User JSON serialization', async () => {
      await assert.rejects(
        () => hashPassword('short'),
        /at least 8 characters/i,
      )

      const hash = await hashPassword('DemoManager!26')
      assert.notEqual(hash, 'DemoManager!26')
      assert.equal(await verifyPassword('DemoManager!26', hash), true)
      assert.equal(await verifyPassword('WrongPassword!26', hash), false)

      const user = new User({
        name: '  Aarav Mehta  ',
        email: '  MANAGER@TASKFLOW.DEMO  ',
        passwordHash: hash,
        role: ROLES.MANAGER,
      })
      await user.validate()

      assert.equal(user.name, 'Aarav Mehta')
      assert.equal(user.email, 'manager@taskflow.demo')
      assert.equal(await user.verifyPassword('DemoManager!26'), true)

      const serialized = JSON.parse(JSON.stringify(user))
      assert.equal(serialized.passwordHash, undefined)

      // Reject invalid email and invalid role
      const invalidUser = new User({
        name: 'X',
        email: 'not-an-email',
        passwordHash: hash,
        role: 'superadmin',
      })
      await assert.rejects(
        () => invalidUser.validate(),
        /ValidationError|valid email|Role/i,
      )
    })

    it('2. validates Project keys, enforces immutable project key, and guarantees project owner is included in deduplicated members', async () => {
      const ownerId = new mongoose.Types.ObjectId()
      const memberId = new mongoose.Types.ObjectId()

      const project = new Project({
        key: '  finx  ',
        name: 'FinTech Portal',
        description: 'Client onboarding portal',
        owner: ownerId,
        members: [memberId, memberId],
      })
      await project.validate()

      assert.equal(project.key, 'FINX')
      assert.equal(project.members.length, 2)
      assert.equal(String(project.members[0]), String(ownerId))
      assert.equal(String(project.members[1]), String(memberId))

      // Archive flag automatically populates archivedAt
      project.isArchived = true
      await project.validate()
      assert.ok(project.archivedAt instanceof Date)

      // Invalid project key (starts with digit or >6 chars) rejected
      const badKeyProject = new Project({
        key: '1INVALIDKEY',
        name: 'Bad Key',
        description: 'Invalid key format',
        owner: ownerId,
      })
      await assert.rejects(() => badKeyProject.validate())
    })

    it('3. validates Task lifecycle fields, Blocked origin invariant, self-dependency/duplicate guards, and alert dismissal uniqueness', async () => {
      const projectId = new mongoose.Types.ObjectId()
      const creatorId = new mongoose.Types.ObjectId()
      const assigneeId = new mongoose.Types.ObjectId()

      const validBlockedTask = new Task({
        project: projectId,
        taskKey: 'FINX-3',
        title: 'Integrate KYC webhook',
        status: TASK_STATUSES.BLOCKED,
        blockedFromStatus: TASK_STATUSES.IN_PROGRESS,
        priority: TASK_PRIORITIES.HIGH,
        assignees: [assigneeId],
        alertDismissals: [{ user: assigneeId, dueDateRevision: 0 }],
        createdBy: creatorId,
      })
      await validBlockedTask.validate()
      assert.equal(validBlockedTask.dueDateRevision, 0)

      // Blocked without blockedFromStatus must fail validation
      const invalidBlocked = new Task({
        project: projectId,
        taskKey: 'FINX-4',
        title: 'Missing origin state',
        status: TASK_STATUSES.BLOCKED,
        blockedFromStatus: null,
        createdBy: creatorId,
      })
      await assert.rejects(
        () => invalidBlocked.validate(),
        /blockedFromStatus/i,
      )

      // Non-Blocked with lingering blockedFromStatus must fail validation
      const lingeringOrigin = new Task({
        project: projectId,
        taskKey: 'FINX-5',
        title: 'Lingering origin state',
        status: TASK_STATUSES.IN_PROGRESS,
        blockedFromStatus: TASK_STATUSES.IN_REVIEW,
        createdBy: creatorId,
      })
      await assert.rejects(
        () => lingeringOrigin.validate(),
        /blockedFromStatus must be null/i,
      )

      // Self-dependency must fail validation
      const selfDepTask = new Task({
        project: projectId,
        taskKey: 'FINX-6',
        title: 'Self dependency task',
        createdBy: creatorId,
      })
      selfDepTask.blockedBy = [selfDepTask._id]
      await assert.rejects(() => selfDepTask.validate(), /cannot list itself/i)

      // Duplicate assignees or duplicate alertDismissals for same user must fail validation
      const dupAssigneeTask = new Task({
        project: projectId,
        taskKey: 'FINX-7',
        title: 'Duplicate assignees',
        assignees: [assigneeId, assigneeId],
        createdBy: creatorId,
      })
      await assert.rejects(
        () => dupAssigneeTask.validate(),
        /Duplicate task assignees/i,
      )

      const dupDismissalTask = new Task({
        project: projectId,
        taskKey: 'FINX-8',
        title: 'Duplicate dismissals',
        assignees: [assigneeId],
        alertDismissals: [{ user: assigneeId }, { user: assigneeId }],
        createdBy: creatorId,
      })
      await assert.rejects(
        () => dupDismissalTask.validate(),
        /alertDismissals/i,
      )
    })

    it('4. enforces TaskEvent comment/field rules and rejects all update or delete queries on immutable timeline records', async () => {
      const taskId = new mongoose.Types.ObjectId()
      const actorId = new mongoose.Types.ObjectId()

      const commentEvent = new TaskEvent({
        task: taskId,
        actor: actorId,
        eventType: TASK_EVENT_TYPES.COMMENT,
        commentBody: '  Verified webhook retry signature.  ',
      })
      await commentEvent.validate()
      assert.equal(
        commentEvent.commentBody,
        'Verified webhook retry signature.',
      )

      // Empty comment rejected
      const emptyComment = new TaskEvent({
        task: taskId,
        actor: actorId,
        eventType: TASK_EVENT_TYPES.COMMENT,
        commentBody: '   ',
      })
      await assert.rejects(
        () => emptyComment.validate(),
        /non-empty commentBody/i,
      )

      // field_changed without field name rejected
      const missingFieldEvent = new TaskEvent({
        task: taskId,
        actor: actorId,
        eventType: TASK_EVENT_TYPES.FIELD_CHANGED,
        oldValue: 'Backlog',
        newValue: 'In Progress',
      })
      await assert.rejects(() => missingFieldEvent.validate(), /field name/i)

      // Query-level immutability hooks reject update and delete operations before hitting the DB
      await assert.rejects(
        () =>
          TaskEvent.updateOne(
            { _id: commentEvent._id },
            { commentBody: 'Edited' },
          ),
        /immutable/i,
      )
      await assert.rejects(
        () =>
          TaskEvent.findOneAndUpdate(
            { _id: commentEvent._id },
            { commentBody: 'Edited' },
          ),
        /immutable/i,
      )
      await assert.rejects(
        () => TaskEvent.deleteOne({ _id: commentEvent._id }),
        /immutable/i,
      )
      await assert.rejects(
        () => TaskEvent.deleteMany({ task: taskId }),
        /immutable/i,
      )
    })

    it('5. verifies schema index definitions and validates all canonical demo seed records against Mongoose models', async () => {
      const userIndexNames = User.schema.indexes().map(([, opts]) => opts.name)
      const projectIndexNames = Project.schema
        .indexes()
        .map(([, opts]) => opts.name)
      const taskIndexNames = Task.schema.indexes().map(([, opts]) => opts.name)
      const eventIndexNames = TaskEvent.schema
        .indexes()
        .map(([, opts]) => opts.name)

      assert.ok(userIndexNames.includes('idx_users_email_unique'))
      assert.ok(projectIndexNames.includes('idx_projects_key_unique'))
      assert.ok(
        projectIndexNames.includes('idx_projects_archived_members_updated'),
      )
      assert.ok(taskIndexNames.includes('idx_tasks_taskKey_unique'))
      assert.ok(taskIndexNames.includes('idx_tasks_project_status_priority'))
      assert.ok(taskIndexNames.includes('idx_tasks_project_dueDate'))
      assert.ok(taskIndexNames.includes('idx_tasks_project_updatedAt'))
      assert.ok(taskIndexNames.includes('idx_tasks_assignees_dueDate'))
      assert.ok(taskIndexNames.includes('idx_tasks_alertDismissals_user'))
      assert.ok(eventIndexNames.includes('idx_taskEvents_task_createdAt_id'))
      assert.ok(eventIndexNames.includes('idx_taskEvents_completions_window'))

      const seedPayload = await buildDemoSeedPayload(new Date())
      assert.equal(seedPayload.users.length, 6)
      assert.equal(seedPayload.projects.length, 4)
      assert.equal(seedPayload.tasks.length, 15)
      assert.equal(seedPayload.taskEvents.length, 28)
      for (const task of seedPayload.tasks) {
        const creation = seedPayload.taskEvents.filter(
          (event) => event.task === task._id && event.eventType === TASK_EVENT_TYPES.TASK_CREATED,
        )
        assert.equal(creation.length, 1, task.taskKey)
        assert.equal(creation[0].actor, task.createdBy)
        assert.equal(creation[0].newValue, task.title)
        assert.equal(creation[0].createdAt.getTime(), task.createdAt.getTime())
      }

      for (const u of seedPayload.users) {
        const doc = new User(u)
        await doc.validate()
        assert.notEqual(u.passwordHash, 'DemoManager!26')
        assert.notEqual(u.passwordHash, 'DemoMember!26')
      }
      for (const p of seedPayload.projects) {
        await new Project(p).validate()
      }
      for (const t of seedPayload.tasks) {
        await new Task(t).validate()
      }
      for (const e of seedPayload.taskEvents) {
        await new TaskEvent(e).validate()
      }
    })
  },
)

const isolatedTestUri = resolveSafeIsolatedTestUri()

describe(
  'Phase 8 Live MongoDB Uniqueness, Relationships & Non-Destructive Seed Integration Suite',
  {
    timeout: 35000,
    skip: !isolatedTestUri
      ? 'Pending TEST_MONGODB_URI configuration (isolated taskflow_test DB required; never runs against MONGODB_URI).'
      : false,
  },
  () => {
    const trackedExtraIds = {
      users: [],
      projects: [],
      tasks: [],
      taskEvents: [],
    }

    before(
      async () => {
        await connectDatabase(isolatedTestUri, {
          silent: true,
          serverSelectionTimeoutMS: 10000,
          connectTimeoutMS: 10000,
          socketTimeoutMS: 20000,
        })

        try {
          assertConnectedToIsolatedTestDb()
          await cleanupIsolatedTestFixtures(trackedExtraIds)
        } catch (setupError) {
          // Always close open sockets if setup fails so the Node process never hangs
          await disconnectDatabase().catch(() => {})
          throw setupError
        }
      },
      { timeout: 20000 },
    )

    after(
      async () => {
        try {
          if (mongoose.connection.readyState === 1) {
            assertConnectedToIsolatedTestDb()
            await cleanupIsolatedTestFixtures(trackedExtraIds)
          }
        } finally {
          await disconnectDatabase()
        }
      },
      { timeout: 20000 },
    )

    it(
      'enforces database-level unique constraints, preserves indexes, populates references, guards live TaskEvent immutability, and runs seedDemoDatabase idempotently',
      { timeout: 25000 },
      async () => {
        assertConnectedToIsolatedTestDb()

        // 1. First seed run populates all canonical fixtures and creates schema indexes
        const firstSeed = await seedDemoDatabase()
        assert.equal(firstSeed.users.inserted, 6)
        assert.equal(firstSeed.projects.inserted, 4)
        assert.equal(firstSeed.tasks.inserted, 15)
        assert.equal(firstSeed.taskEvents.inserted, 28)

        // 2. Second seed run is non-destructive and skips all existing records
        const secondSeed = await seedDemoDatabase()
        assert.equal(secondSeed.users.inserted, 0)
        assert.equal(secondSeed.users.skipped, 6)
        assert.equal(secondSeed.projects.inserted, 0)
        assert.equal(secondSeed.projects.skipped, 4)
        assert.equal(secondSeed.tasks.inserted, 0)
        assert.equal(secondSeed.tasks.skipped, 15)
        assert.equal(secondSeed.taskEvents.inserted, 0)
        assert.equal(secondSeed.taskEvents.skipped, 28)
        const seededCreationEvents = await TaskEvent.find({
          task: { $in: Object.values(SEED_TASK_IDS) }, eventType: TASK_EVENT_TYPES.TASK_CREATED,
        }).lean()
        assert.equal(seededCreationEvents.length, 15)
        assert.equal(new Set(seededCreationEvents.map(({ task }) => String(task))).size, 15)

        // An ordinary reseed must not retrofit newly added fixture history.
        const missingFixtureEvent = seededCreationEvents.find(({ task }) => String(task) === SEED_TASK_IDS.FINX_5)
        assert.equal(missingFixtureEvent.metadata.source, 'demo_seed_fixture')
        assertConnectedToIsolatedTestDb()
        await TaskEvent.collection.deleteOne({ _id: missingFixtureEvent._id, task: missingFixtureEvent.task })
        const existingInstallation = await seedDemoDatabase()
        assert.equal(existingInstallation.taskEvents.inserted, 0)
        assert.equal(await TaskEvent.exists({ _id: missingFixtureEvent._id }), null)

        // 3. Verify required database indexes are present and preserved on taskflow_test
        const liveTaskIndexes = await Task.collection.indexes()
        const liveTaskIndexNames = liveTaskIndexes.map((idx) => idx.name)
        assert.ok(liveTaskIndexNames.includes('idx_tasks_taskKey_unique'))
        assert.ok(
          liveTaskIndexNames.includes('idx_tasks_project_status_priority'),
        )
        assert.ok(liveTaskIndexNames.includes('idx_tasks_project_dueDate'))
        assert.ok(liveTaskIndexNames.includes('idx_tasks_assignees_dueDate'))

        // 4. Database unique index constraints reject duplicate User.email, Project.key, and Task.taskKey
        await assert.rejects(
          () =>
            User.create({
              name: 'Duplicate Email',
              email: 'manager@taskflow.demo',
              passwordHash:
                '$2a$10$abcdefghijklmnopqrstuv123456789012345678901234',
              role: ROLES.MEMBER,
            }),
          (err) => err.code === 11000,
        )

        await assert.rejects(
          () =>
            Project.create({
              key: 'FINX',
              name: 'Duplicate Project Key',
              description: 'Must be rejected by idx_projects_key_unique',
              owner: SEED_USER_IDS.AARAV_MANAGER,
            }),
          (err) => err.code === 11000,
        )

        await assert.rejects(
          () =>
            Task.create({
              project: SEED_PROJECT_IDS.FINX_ACTIVE,
              taskKey: 'FINX-3',
              title: 'Duplicate Task Key',
              createdBy: SEED_USER_IDS.AARAV_MANAGER,
            }),
          (err) => err.code === 11000,
        )

        // 5. Populate relationships across Task -> Project, Assignees, and BlockedBy
        const populatedFinx3 = await Task.findOne({ taskKey: 'FINX-3' })
          .populate('project', 'key name')
          .populate('assignees', 'name email role')
          .populate('blockedBy', 'taskKey status')
        assert.equal(populatedFinx3.project.key, 'FINX')
        assert.equal(populatedFinx3.assignees[0].email, 'member@taskflow.demo')
        assert.equal(populatedFinx3.blockedBy[0].taskKey, 'FINX-2')

        // 6. Live persisted TaskEvent immutability enforcement
        const persistedComment = await TaskEvent.findById(
          '675700000000000000005015',
        ).populate('actor', 'email')
        assert.equal(persistedComment.actor.email, 'member@taskflow.demo')
        const originalBody = persistedComment.commentBody

        await assert.rejects(
          () =>
            TaskEvent.updateOne(
              { _id: persistedComment._id },
              { commentBody: 'Tampered comment' },
            ),
          /immutable/i,
        )
        await assert.rejects(
          () => TaskEvent.deleteOne({ _id: persistedComment._id }),
          /immutable/i,
        )

        const verifiedUnchanged = await TaskEvent.findById(
          persistedComment._id,
        ).lean()
        assert.equal(verifiedUnchanged.commentBody, originalBody)
      },
    )
  },
)
