import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import request from 'supertest'
import '../src/config/env.js'
import { createApp } from '../src/app.js'
import {
  connectDatabase,
  describeSafeMongoTarget,
  disconnectDatabase,
} from '../src/config/db.js'
import { loadEnvConfig } from '../src/config/env.js'
import { ROLES, TASK_EVENT_TYPES } from '../src/constants/domainConstants.js'
import { Project, Task, TaskEvent, User } from '../src/models/index.js'
import {
  DEMO_ACCOUNT_DIRECTORY,
  SEED_PROJECT_IDS,
  SEED_TASK_IDS,
  SEED_USER_IDS,
} from '../src/seeds/demoSeedData.js'
import { seedDemoDatabase } from '../src/seeds/seedDatabase.js'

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

async function cleanupPhase9TestFixtures(extraIds = {}) {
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

  await TaskEvent.collection.deleteMany({
    $or: [
      { _id: { $in: eventObjectIds } },
      { task: { $in: taskObjectIds } },
      { 'metadata.reason': 'project_member_removed' },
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
      { key: { $in: ['FINX', 'HLTH', 'RETL', 'LEGC', 'OPSX', 'OWNERX'] } },
    ],
  })

  await User.deleteMany({
    $or: [{ _id: { $in: userObjectIds } }, { email: { $in: seedEmails } }],
  })
}

const isolatedTestUri = resolveSafeIsolatedTestUri()

describe(
  'Phase 9 Real Authentication, RBAC & Project Management APIs Integration Suite',
  {
    timeout: 45000,
    skip: !isolatedTestUri
      ? 'Pending TEST_MONGODB_URI configuration (isolated taskflow_test DB required).'
      : false,
  },
  () => {
    const app = createApp({ clientOrigins: ['http://localhost:5173'] })
    const trackedExtraIds = {
      users: [],
      projects: [],
      tasks: [],
      taskEvents: [],
    }

    let managerToken = ''
    let priyaToken = ''
    let kiranToken = ''
    let jwtConfig = null

    before(
      async () => {
        jwtConfig = loadEnvConfig(process.env, {
          requireDatabase: false,
          requireJwt: true,
        })

        await connectDatabase(isolatedTestUri, {
          silent: true,
          serverSelectionTimeoutMS: 10000,
          connectTimeoutMS: 10000,
          socketTimeoutMS: 25000,
        })

        try {
          assertConnectedToIsolatedTestDb()
          await cleanupPhase9TestFixtures(trackedExtraIds)
          await seedDemoDatabase()
        } catch (setupError) {
          await disconnectDatabase().catch(() => {})
          throw setupError
        }
      },
      { timeout: 25000 },
    )

    after(
      async () => {
        try {
          if (mongoose.connection.readyState === 1) {
            assertConnectedToIsolatedTestDb()
            await cleanupPhase9TestFixtures(trackedExtraIds)
          }
        } finally {
          await disconnectDatabase()
        }
      },
      { timeout: 20000 },
    )

    it(
      '1–7. authenticates seeded manager and member accounts, rejects invalid/missing credentials and bad/expired/deleted-user JWTs, serves /api/auth/me and role-scoped /api/users, and redacts secrets',
      { timeout: 15000 },
      async () => {
        assertConnectedToIsolatedTestDb()

        // 1. Valid seeded manager login (with whitespace + uppercase email normalization)
        const mgrLogin = await request(app).post('/api/auth/login').send({
          email: '  MANAGER@TASKFLOW.DEMO  ',
          password: 'DemoManager!26',
        })
        assert.equal(mgrLogin.status, 200)
        assert.equal(mgrLogin.body.success, true)
        assert.ok(mgrLogin.body.token)
        assert.equal(mgrLogin.body.user._id, SEED_USER_IDS.AARAV_MANAGER)
        assert.equal(mgrLogin.body.user.role, ROLES.MANAGER)
        assert.equal(mgrLogin.body.user.passwordHash, undefined)
        managerToken = mgrLogin.body.token

        // 2. Valid seeded member login (Priya + Kiran)
        const priyaLogin = await request(app).post('/api/auth/login').send({
          email: 'member@taskflow.demo',
          password: 'DemoMember!26',
        })
        assert.equal(priyaLogin.status, 200)
        assert.equal(priyaLogin.body.user._id, SEED_USER_IDS.PRIYA_MEMBER)
        assert.equal(priyaLogin.body.user.role, ROLES.MEMBER)
        assert.equal(priyaLogin.body.user.passwordHash, undefined)
        priyaToken = priyaLogin.body.token

        const kiranLogin = await request(app).post('/api/auth/login').send({
          email: 'newmember@taskflow.demo',
          password: 'DemoMember!26',
        })
        assert.equal(kiranLogin.status, 200)
        kiranToken = kiranLogin.body.token

        // 3. Invalid email and wrong password both return 401 with generic error message
        const wrongPass = await request(app).post('/api/auth/login').send({
          email: 'manager@taskflow.demo',
          password: 'WrongPassword!99',
        })
        assert.equal(wrongPass.status, 401)
        assert.equal(wrongPass.body.message, 'Invalid email or password.')

        const unknownEmail = await request(app).post('/api/auth/login').send({
          email: 'nobody@taskflow.demo',
          password: 'DemoManager!26',
        })
        assert.equal(unknownEmail.status, 401)
        assert.equal(unknownEmail.body.message, 'Invalid email or password.')

        // 4. Missing or malformed login fields return 400
        const missingFields = await request(app)
          .post('/api/auth/login')
          .send({ email: '' })
        assert.equal(missingFields.status, 400)

        const badEmailFormat = await request(app)
          .post('/api/auth/login')
          .send({ email: 'invalid-email', password: 'DemoManager!26' })
        assert.equal(badEmailFormat.status, 400)

        const nonStringField = await request(app)
          .post('/api/auth/login')
          .send({ email: { $ne: null }, password: 'DemoManager!26' })
        assert.equal(nonStringField.status, 400)

        // 5. Missing, malformed, invalid-signature, expired, and nonexistent-user JWTs all rejected with 401
        assert.equal((await request(app).get('/api/auth/me')).status, 401)
        assert.equal(
          (
            await request(app)
              .get('/api/auth/me')
              .set('Authorization', 'Basic abc123')
          ).status,
          401,
        )
        assert.equal(
          (
            await request(app)
              .get('/api/auth/me')
              .set('Authorization', 'Bearer not.a.jwt')
          ).status,
          401,
        )

        const wrongSecretToken = jwt.sign(
          { sub: SEED_USER_IDS.AARAV_MANAGER },
          'completely_wrong_signing_secret_value_123456',
          { algorithm: 'HS256', expiresIn: '1h' },
        )
        assert.equal(
          (
            await request(app)
              .get('/api/auth/me')
              .set('Authorization', `Bearer ${wrongSecretToken}`)
          ).status,
          401,
        )

        const expiredToken = jwt.sign(
          { sub: SEED_USER_IDS.AARAV_MANAGER },
          jwtConfig.jwtSecret,
          { algorithm: 'HS256', expiresIn: -10 },
        )
        const expiredRes = await request(app)
          .get('/api/auth/me')
          .set('Authorization', `Bearer ${expiredToken}`)
        assert.equal(expiredRes.status, 401)
        assert.equal(expiredRes.body.error.code, 'TOKEN_EXPIRED')

        const ghostUserToken = jwt.sign(
          { sub: new mongoose.Types.ObjectId().toString() },
          jwtConfig.jwtSecret,
          { algorithm: 'HS256', expiresIn: '1h' },
        )
        const ghostRes = await request(app)
          .get('/api/auth/me')
          .set('Authorization', `Bearer ${ghostUserToken}`)
        assert.equal(ghostRes.status, 401)
        assert.equal(ghostRes.body.error.code, 'USER_NOT_FOUND')

        // 6. Authenticated current-user retrieval
        const meRes = await request(app)
          .get('/api/auth/me')
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(meRes.status, 200)
        assert.equal(meRes.body.user.email, 'manager@taskflow.demo')
        assert.equal(meRes.body.user.role, ROLES.MANAGER)
        assert.equal(meRes.body.user.passwordHash, undefined)

        // 7 & Task 4. Directory visibility scoping & secret redaction on GET /api/users
        const mgrUsersRes = await request(app)
          .get('/api/users')
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(mgrUsersRes.status, 200)
        assert.equal(mgrUsersRes.body.users.length, 6)

        // Priya belongs to FINX, HLTH, LEGC -> sees Aarav, Marcus, Priya, Sofia (4); NEVER Elena (RETL-only) or Kiran (unassigned)
        const priyaUsersRes = await request(app)
          .get('/api/users')
          .set('Authorization', `Bearer ${priyaToken}`)
        assert.equal(priyaUsersRes.status, 200)
        const priyaVisibleEmails = priyaUsersRes.body.users.map((u) => u.email)
        assert.equal(priyaVisibleEmails.length, 4)
        assert.ok(!priyaVisibleEmails.includes('elena@taskflow.demo'))
        assert.ok(!priyaVisibleEmails.includes('newmember@taskflow.demo'))

        // Kiran belongs to 0 projects -> sees only himself
        const kiranUsersRes = await request(app)
          .get('/api/users')
          .set('Authorization', `Bearer ${kiranToken}`)
        assert.equal(kiranUsersRes.status, 200)
        assert.deepEqual(
          kiranUsersRes.body.users.map((u) => u.email),
          ['newmember@taskflow.demo'],
        )

        const serializedUsers = JSON.stringify(mgrUsersRes.body)
        assert.ok(!serializedUsers.includes('passwordHash'))
        assert.ok(!serializedUsers.includes(jwtConfig.jwtSecret))
      },
    )

    it(
      '8–15, 28 & 29. enforces project visibility, search, manager-only creation/editing, duplicate-key & immutable-key rules, owner auto-membership, invalid IDs, and blocks role/actor impersonation',
      { timeout: 15000 },
      async () => {
        assertConnectedToIsolatedTestDb()

        // 8. Manager sees all 3 active projects (archived LEGC excluded by default) + search works
        const mgrProjects = await request(app)
          .get('/api/projects')
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(mgrProjects.status, 200)
        assert.deepEqual(
          mgrProjects.body.projects.map((p) => p.key).sort(),
          ['FINX', 'HLTH', 'RETL'],
        )
        const finxDto = mgrProjects.body.projects.find((p) => p.key === 'FINX')
        assert.equal(finxDto.taskStats.totalTasks, 6)
        assert.equal(finxDto.taskStats.completedTasks, 2)
        assert.equal(finxDto.ownerDetails.email, 'manager@taskflow.demo')
        assert.equal(finxDto.memberDetails.length, 3)

        const searchRes = await request(app)
          .get('/api/projects?search=inventory')
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(searchRes.status, 200)
        assert.deepEqual(
          searchRes.body.projects.map((p) => p.key),
          ['RETL'],
        )

        // 9. Member Priya sees only joined active projects (FINX, HLTH); Kiran sees 0
        const priyaProjects = await request(app)
          .get('/api/projects')
          .set('Authorization', `Bearer ${priyaToken}`)
        assert.equal(priyaProjects.status, 200)
        assert.deepEqual(
          priyaProjects.body.projects.map((p) => p.key).sort(),
          ['FINX', 'HLTH'],
        )

        const kiranProjects = await request(app)
          .get('/api/projects')
          .set('Authorization', `Bearer ${kiranToken}`)
        assert.equal(kiranProjects.status, 200)
        assert.equal(kiranProjects.body.projects.length, 0)

        // 10. Unauthorized direct project access (Priya requesting RETL) rejected with 403
        const unauthorizedRetl = await request(app)
          .get(`/api/projects/${SEED_PROJECT_IDS.RETL_ACTIVE}`)
          .set('Authorization', `Bearer ${priyaToken}`)
        assert.equal(unauthorizedRetl.status, 403)

        // 11 & 15. Manager creates project with normalized key; owner is auto-added to members even when omitted from members array
        const createRes = await request(app)
          .post('/api/projects')
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            key: '  opsx  ',
            name: '  Operations Reliability Hub  ',
            description: '  Incident runbooks and SLA telemetry.  ',
            owner: SEED_USER_IDS.ELENA_MANAGER,
            members: [SEED_USER_IDS.MARCUS_MEMBER],
          })
        assert.equal(createRes.status, 201)
        const createdOpsx = createRes.body.project
        trackedExtraIds.projects.push(createdOpsx._id)
        assert.equal(createdOpsx.key, 'OPSX')
        assert.equal(createdOpsx.name, 'Operations Reliability Hub')
        assert.ok(createdOpsx.members.includes(SEED_USER_IDS.ELENA_MANAGER))
        assert.ok(createdOpsx.members.includes(SEED_USER_IDS.MARCUS_MEMBER))
        assert.equal(createdOpsx.memberCount, 2)

        // 12 & 29. Member project creation rejected (403) — even if member forges a token claiming role:'manager' or sends role:'manager' in body!
        const forgedRoleToken = jwt.sign(
          {
            sub: SEED_USER_IDS.PRIYA_MEMBER,
            role: ROLES.MANAGER,
          },
          jwtConfig.jwtSecret,
          { algorithm: 'HS256', expiresIn: '1h' },
        )
        const spoofedCreate = await request(app)
          .post('/api/projects')
          .set('Authorization', `Bearer ${forgedRoleToken}`)
          .send({
            key: 'HACK',
            name: 'Spoofed Manager Attempt',
            description: 'Must be blocked by MongoDB user lookup',
            owner: SEED_USER_IDS.PRIYA_MEMBER,
          })
        assert.equal(spoofedCreate.status, 403)

        // Mass-assignment protection on create (isArchived / taskSeq rejected with 400)
        const massAssignCreate = await request(app)
          .post('/api/projects')
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            key: 'MASS',
            name: 'Mass Assign Attempt',
            description: 'Protected fields should fail',
            owner: SEED_USER_IDS.AARAV_MANAGER,
            isArchived: true,
          })
        assert.equal(massAssignCreate.status, 400)
        assert.equal(massAssignCreate.body.error.code, 'UNSUPPORTED_FIELDS')

        // 13. Duplicate project key rejected with 409
        const dupCreate = await request(app)
          .post('/api/projects')
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            key: 'opsx',
            name: 'Duplicate Key Project',
            description: 'Should fail with 409',
            owner: SEED_USER_IDS.AARAV_MANAGER,
          })
        assert.equal(dupCreate.status, 409)

        // 14 & 15. Project editing updates details, transfers owner (auto-adding new owner to members), preserves tasks, and rejects key mutation
        const editRes = await request(app)
          .patch(`/api/projects/${createdOpsx._id}`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            name: 'Operations & SRE Hub',
            description: 'Updated description',
            owner: SEED_USER_IDS.KIRAN_NEW_MEMBER,
          })
        assert.equal(editRes.status, 200)
        assert.equal(editRes.body.project.name, 'Operations & SRE Hub')
        assert.equal(
          editRes.body.project.owner,
          SEED_USER_IDS.KIRAN_NEW_MEMBER,
        )
        assert.ok(
          editRes.body.project.members.includes(SEED_USER_IDS.KIRAN_NEW_MEMBER),
        )

        const keyChangeAttempt = await request(app)
          .patch(`/api/projects/${createdOpsx._id}`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            key: 'RENAM',
            name: 'Attempted Key Rename',
          })
        assert.equal(keyChangeAttempt.status, 400)
        assert.equal(
          keyChangeAttempt.body.error.code,
          'IMMUTABLE_PROJECT_KEY',
        )

        // 28. Invalid identifiers (400) and nonexistent project IDs (404)
        const invalidIdRes = await request(app)
          .get('/api/projects/not-a-valid-objectid')
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(invalidIdRes.status, 400)

        const missingIdRes = await request(app)
          .get(`/api/projects/${new mongoose.Types.ObjectId().toString()}`)
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(missingIdRes.status, 404)
      },
    )

    it(
      '16–22. manages project membership, blocks duplicate members & owner removal, and atomically cascades task unassignment + immutable events + access revocation on member removal',
      { timeout: 15000 },
      async () => {
        assertConnectedToIsolatedTestDb()

        // 16. Add Sofia Chen to FINX
        const addRes = await request(app)
          .post(`/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/members`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({ userId: SEED_USER_IDS.SOFIA_MEMBER })
        assert.equal(addRes.status, 200)
        assert.ok(
          addRes.body.project.members.includes(SEED_USER_IDS.SOFIA_MEMBER),
        )

        // 17. Duplicate membership rejected with 409
        const dupMemberRes = await request(app)
          .post(`/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/members`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({ userId: SEED_USER_IDS.SOFIA_MEMBER })
        assert.equal(dupMemberRes.status, 409)

        // Nonexistent user ID on add member rejected with 404
        const ghostMemberRes = await request(app)
          .post(`/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/members`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({ userId: new mongoose.Types.ObjectId().toString() })
        assert.equal(ghostMemberRes.status, 404)

        // Member attempting to add/remove members rejected with 403
        const memberAddAttempt = await request(app)
          .post(`/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/members`)
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({ userId: SEED_USER_IDS.KIRAN_NEW_MEMBER })
        assert.equal(memberAddAttempt.status, 403)

        // 18. Project owner removal rejected with 400
        const removeOwnerRes = await request(app)
          .delete(
            `/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/members/${SEED_USER_IDS.AARAV_MANAGER}`,
          )
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(removeOwnerRes.status, 400)
        assert.equal(removeOwnerRes.body.error.code, 'CANNOT_REMOVE_OWNER')

        // 19, 20, 21 & 22. Remove Priya Nair from FINX (Priya was assigned to FINX-1, FINX-2, FINX-3, FINX-5, FINX-6)
        const eventsBeforeCount = await TaskEvent.countDocuments({
          eventType: TASK_EVENT_TYPES.UNASSIGNED,
          'metadata.reason': 'project_member_removed',
        })

        const removePriyaRes = await request(app)
          .delete(
            `/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/members/${SEED_USER_IDS.PRIYA_MEMBER}`,
          )
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(removePriyaRes.status, 200)
        assert.equal(removePriyaRes.body.unassignedTaskCount, 5)
        assert.deepEqual(removePriyaRes.body.affectedTaskKeys.sort(), [
          'FINX-1',
          'FINX-2',
          'FINX-3',
          'FINX-5',
          'FINX-6',
        ])
        assert.equal(
          removePriyaRes.body.project.members.includes(
            SEED_USER_IDS.PRIYA_MEMBER,
          ),
          false,
        )

        // 20. Verify Priya unassigned from FINX tasks while co-assignees (Marcus on FINX-2, Aarav on FINX-1/FINX-6) and FINX-3 blockedBy dependency are preserved
        const finx2 = await Task.findById(SEED_TASK_IDS.FINX_2).lean()
        const finx3 = await Task.findById(SEED_TASK_IDS.FINX_3).lean()
        assert.deepEqual(
          finx2.assignees.map((id) => String(id)),
          [SEED_USER_IDS.MARCUS_MEMBER],
        )
        assert.deepEqual(finx3.assignees, [])
        assert.equal(finx3.alertDismissals.length, 0)
        assert.deepEqual(
          finx3.blockedBy.map((id) => String(id)),
          [SEED_TASK_IDS.FINX_2],
        )

        // 21. Verify 5 immutable unassignment events were created with actor = Aarav Manager and oldValue = Priya
        const newEvents = await TaskEvent.find({
          eventType: TASK_EVENT_TYPES.UNASSIGNED,
          'metadata.reason': 'project_member_removed',
        }).lean()
        assert.equal(newEvents.length, eventsBeforeCount + 5)
        for (const evt of newEvents) {
          trackedExtraIds.taskEvents.push(String(evt._id))
          assert.equal(String(evt.actor), SEED_USER_IDS.AARAV_MANAGER)
          assert.equal(evt.field, 'assignees')
          assert.equal(evt.oldValue, SEED_USER_IDS.PRIYA_MEMBER)
          assert.equal(evt.newValue, null)
        }

        // 22. Verify Priya's access to FINX is immediately revoked (403 on direct GET, excluded from list)
        const priyaFinxDirect = await request(app)
          .get(`/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}`)
          .set('Authorization', `Bearer ${priyaToken}`)
        assert.equal(priyaFinxDirect.status, 403)

        const priyaListAfterRemoval = await request(app)
          .get('/api/projects')
          .set('Authorization', `Bearer ${priyaToken}`)
        assert.deepEqual(
          priyaListAfterRemoval.body.projects.map((p) => p.key),
          ['HLTH'],
        )
      },
    )

    it(
      '23–27. archives and restores projects (manager-only), excludes archived projects from active lists, enforces read-only restrictions while archived, and preserves tasks and timeline events intact',
      { timeout: 15000 },
      async () => {
        assertConnectedToIsolatedTestDb()

        // 24. Member cannot archive, restore, or list archived portfolio projects
        assert.equal(
          (
            await request(app)
              .patch(`/api/projects/${SEED_PROJECT_IDS.HLTH_ACTIVE}/archive`)
              .set('Authorization', `Bearer ${priyaToken}`)
          ).status,
          403,
        )
        assert.equal(
          (
            await request(app)
              .patch(`/api/projects/${SEED_PROJECT_IDS.LEGC_ARCHIVED}/restore`)
              .set('Authorization', `Bearer ${priyaToken}`)
          ).status,
          403,
        )
        assert.equal(
          (
            await request(app)
              .get('/api/projects?archived=true')
              .set('Authorization', `Bearer ${priyaToken}`)
          ).status,
          403,
        )

        // 23 & 25. Manager archives HLTH -> excluded from default active list, appears in archived=true list, still readable in read-only mode
        const hlthTasksBefore = await Task.countDocuments({
          project: SEED_PROJECT_IDS.HLTH_ACTIVE,
        })
        const hlthEventsBefore = await TaskEvent.countDocuments({
          task: {
            $in: [
              SEED_TASK_IDS.HLTH_1,
              SEED_TASK_IDS.HLTH_2,
              SEED_TASK_IDS.HLTH_3,
              SEED_TASK_IDS.HLTH_4,
            ],
          },
        })

        const archiveRes = await request(app)
          .patch(`/api/projects/${SEED_PROJECT_IDS.HLTH_ACTIVE}/archive`)
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(archiveRes.status, 200)
        assert.equal(archiveRes.body.project.isArchived, true)
        assert.ok(archiveRes.body.project.archivedAt)

        const activeDuringArchive = await request(app)
          .get('/api/projects')
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(
          activeDuringArchive.body.projects.some((p) => p.key === 'HLTH'),
          false,
        )

        const archivedListRes = await request(app)
          .get('/api/projects?archived=true')
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(archivedListRes.status, 200)
        assert.ok(
          archivedListRes.body.projects.some((p) => p.key === 'HLTH'),
        )
        assert.ok(
          archivedListRes.body.projects.some((p) => p.key === 'LEGC'),
        )

        // Authorized member Priya can still view HLTH details in read-only mode while archived
        const priyaReadArchived = await request(app)
          .get(`/api/projects/${SEED_PROJECT_IDS.HLTH_ACTIVE}`)
          .set('Authorization', `Bearer ${priyaToken}`)
        assert.equal(priyaReadArchived.status, 200)
        assert.equal(priyaReadArchived.body.project.isArchived, true)

        // 26. Archived project mutations (edit, add member, remove member, re-archive) all rejected with 400
        assert.equal(
          (
            await request(app)
              .patch(`/api/projects/${SEED_PROJECT_IDS.HLTH_ACTIVE}`)
              .set('Authorization', `Bearer ${managerToken}`)
              .send({ name: 'Should Fail While Archived' })
          ).status,
          400,
        )
        assert.equal(
          (
            await request(app)
              .post(`/api/projects/${SEED_PROJECT_IDS.HLTH_ACTIVE}/members`)
              .set('Authorization', `Bearer ${managerToken}`)
              .send({ userId: SEED_USER_IDS.MARCUS_MEMBER })
          ).status,
          400,
        )
        assert.equal(
          (
            await request(app)
              .delete(
                `/api/projects/${SEED_PROJECT_IDS.HLTH_ACTIVE}/members/${SEED_USER_IDS.PRIYA_MEMBER}`,
              )
              .set('Authorization', `Bearer ${managerToken}`)
          ).status,
          400,
        )

        // 23 & 27. Restore HLTH -> active again with all tasks, stats, memberships, dependencies, and timeline events preserved
        const restoreRes = await request(app)
          .patch(`/api/projects/${SEED_PROJECT_IDS.HLTH_ACTIVE}/restore`)
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(restoreRes.status, 200)
        assert.equal(restoreRes.body.project.isArchived, false)
        assert.equal(restoreRes.body.project.archivedAt, null)
        assert.equal(restoreRes.body.project.taskStats.totalTasks, 4)

        const hlthTasksAfter = await Task.countDocuments({
          project: SEED_PROJECT_IDS.HLTH_ACTIVE,
        })
        const hlthEventsAfter = await TaskEvent.countDocuments({
          task: {
            $in: [
              SEED_TASK_IDS.HLTH_1,
              SEED_TASK_IDS.HLTH_2,
              SEED_TASK_IDS.HLTH_3,
              SEED_TASK_IDS.HLTH_4,
            ],
          },
        })
        assert.equal(hlthTasksAfter, hlthTasksBefore)
        assert.equal(hlthEventsAfter, hlthEventsBefore)
      },
    )

    it('Phase 16C canonicalizes project, membership, assignment and discovery IDs', async () => {
      assertConnectedToIsolatedTestDb()
      const makeUser = async (index) => {
        const id = new mongoose.Types.ObjectId('ab' + new mongoose.Types.ObjectId().toHexString().slice(2))
        trackedExtraIds.users.push(String(id))
        const fixture = await User.findById(SEED_USER_IDS.PRIYA_MEMBER).select('+passwordHash')
        await User.create({
          _id: id, name: `Phase 16C Fixture ${index}`, role: ROLES.MEMBER,
          email: `phase16c-${id}@example.test`, passwordHash: fixture.passwordHash,
        })
        return String(id)
      }
      const owner = await makeUser(1)
      const other = await makeUser(2)
      const login = await request(app).post('/api/auth/login')
        .send({ email: 'manager@taskflow.demo', password: 'DemoManager!26' }).expect(200)
      const auth = (req) => req.set('Authorization', `Bearer ${login.body.token}`)
      const postProject = (body) => auth(request(app).post('/api/projects')).send(body)
      const created = await postProject({
        key: 'P16C', name: 'Case fixture', description: 'Isolated only',
        owner: owner.toUpperCase(), members: [owner, owner.toUpperCase(), SEED_USER_IDS.AARAV_MANAGER],
      }).expect(201)
      const projectId = created.body.project._id
      trackedExtraIds.projects.push(projectId)
      assert.equal(created.body.project.owner, owner)
      assert.equal(created.body.project.members.filter((id) => id === owner).length, 1)
      const projectPath = `/api/projects/${projectId.toUpperCase()}`
      const add = (id) => auth(request(app).post(projectPath + '/members')).send({ userId: id })
      const remove = (id) => auth(request(app).delete(projectPath + '/members/' + id))
      const ownerGuard = await remove(owner.toUpperCase()).expect(400)
      assert.equal(ownerGuard.body.error.code, 'CANNOT_REMOVE_OWNER')
      await add(other.toUpperCase()).expect(200)
      const duplicate = await add(other).expect(409)
      assert.equal(duplicate.body.error.code, 'DUPLICATE_MEMBER')
      const malformed = await add('z'.repeat(24)).expect(400)
      assert.equal(malformed.body.error.code, 'INVALID_IDENTIFIER')
      const transferred = await auth(request(app).patch(projectPath))
        .send({ owner: other.toUpperCase() }).expect(200)
      assert.equal(transferred.body.project.owner, other)
      assert.equal(transferred.body.project.members.filter((id) => id === other).length, 1)

      const task = await auth(request(app).post(projectPath + '/tasks')).send({
        title: 'Case fixture task', projectId: projectId.toUpperCase(), assignees: [owner.toUpperCase()],
      }).expect(201)
      const taskId = task.body.task._id
      trackedExtraIds.tasks.push(taskId)
      assert.deepEqual(task.body.task.assignees, [owner])

      const taskPath = `/api/tasks/${taskId.toUpperCase()}`
      const duplicateAssignees = await auth(request(app).patch(taskPath))
        .send({ assignees: [owner, owner.toUpperCase()] }).expect(400)
      assert.equal(duplicateAssignees.body.error.code, 'DUPLICATE_ASSIGNEES')
      await auth(request(app).patch(taskPath)).send({ assignees: [owner.toUpperCase()] }).expect(200)
      const added = await auth(request(app).post(taskPath + '/assignees'))
        .send({ userIds: [other.toUpperCase()] }).expect(200)
      assert.deepEqual(new Set(added.body.task.assignees), new Set([owner, other]))
      const query = await auth(request(app).get('/api/tasks'))
        .query({ project: projectId.toUpperCase(), assignee: owner.toUpperCase() }).expect(200)
      assert.deepEqual(query.body.tasks.map(({ _id }) => _id), [taskId])
      await remove(owner.toUpperCase()).expect(200)
      const stored = await Task.findById(taskId).lean()
      assert.deepEqual(stored.assignees.map(String), [other])
      assert.ok(await TaskEvent.exists({ task: taskId, eventType: TASK_EVENT_TYPES.UNASSIGNED, oldValue: owner }))
    })
  },
)
