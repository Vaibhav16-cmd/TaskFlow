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
  MAX_BULK_TASK_IDS,
  bulkUpdateTasks as bulkUpdateTasksService,
} from '../src/services/taskService.js'
import { CSV_HEADERS, escapeCsvCell } from '../src/utils/csvExport.js'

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

async function cleanupPhase11TestFixtures() {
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

describe('Phase 11 CSV Escaping & Formula-Injection Unit Suite', () => {
  it('45 & 46. escapes commas, double quotes, and newlines (RFC-4180) and neutralizes spreadsheet formula triggers', () => {
    assert.equal(escapeCsvCell(null), '')
    assert.equal(escapeCsvCell(undefined), '')
    assert.equal(escapeCsvCell('FINX-1'), 'FINX-1')

    // OWASP spreadsheet formula triggers (=, +, -, @, \t, \r, and leading whitespace + trigger)
    assert.equal(escapeCsvCell('=CMD()'), "'=CMD()")
    assert.equal(escapeCsvCell('+SUM(A1:A2)'), "'+SUM(A1:A2)")
    assert.equal(escapeCsvCell('-10+5'), "'-10+5")
    assert.equal(escapeCsvCell('@IMPORTXML()'), "'@IMPORTXML()")
    assert.equal(escapeCsvCell('\t=1+1'), "'\t=1+1")
    assert.equal(escapeCsvCell('\r=1+1'), '"\'\r=1+1"')
    assert.equal(
      escapeCsvCell('  =HYPERLINK("http://evil")'),
      '"\'  =HYPERLINK(""http://evil"")"',
    )

    assert.equal(escapeCsvCell('\n=1+1'), '"\'\n=1+1"')
    assert.equal(escapeCsvCell('\u00a0@SUM(A1)'), "'\u00a0@SUM(A1)")
    assert.equal(escapeCsvCell('＝1+1'), "'＝1+1")

    // RFC-4180 commas, quotes, and multiline values
    assert.equal(escapeCsvCell('Alpha, Beta'), '"Alpha, Beta"')
    assert.equal(escapeCsvCell('Say "Hello"'), '"Say ""Hello"""')
    assert.equal(
      escapeCsvCell('Line 1, comma\nLine 2 "quoted"'),
      '"Line 1, comma\nLine 2 ""quoted"""',
    )
  })
})

const isolatedTestUri = resolveSafeIsolatedTestUri()

describe(
  'Phase 11 Real Server-Side Task Discovery, Partial-Success Bulk Operations & CSV Export Suite',
  {
    timeout: 85000,
    skip: !isolatedTestUri
      ? 'Pending TEST_MONGODB_URI configuration (isolated taskflow_test DB required).'
      : false,
  },
  () => {
    const app = createApp({ clientOrigins: ['http://localhost:5173'] })

    let managerToken = ''
    let priyaToken = ''
    let marcusToken = ''
    let kiranToken = ''
    let managerUser = null
    let softDeletedTaskId = ''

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
          await cleanupPhase11TestFixtures()
          await seedDemoDatabase()

          const [mgrLogin, priyaLogin, marcusLogin, kiranLogin] =
            await Promise.all([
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
              request(app).post('/api/auth/login').send({
                email: 'newmember@taskflow.demo',
                password: 'DemoMember!26',
              }),
            ])

          managerToken = mgrLogin.body.token
          managerUser = mgrLogin.body.user
          priyaToken = priyaLogin.body.token
          marcusToken = marcusLogin.body.token
          kiranToken = kiranLogin.body.token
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
            await cleanupPhase11TestFixtures()
          }
        } finally {
          await disconnectDatabase()
        }
      },
      { timeout: 25000 },
    )

    it(
      '1–14, 23 & 24. enforces discovery authentication, RBAC scoping, empty-member & unauthorized-project isolation, archived/soft-deleted exclusion, regex-safe search, and individual/combined filters',
      { timeout: 25000 },
      async () => {
        assertConnectedToIsolatedTestDb()

        // 1. Unauthenticated access rejected
        assert.equal((await request(app).get('/api/tasks')).status, 401)

        // 2 & 5. Manager sees all 13 active tasks across FINX (6), HLTH (4), RETL (3); archived LEGC (2) excluded
        const mgrAll = await request(app)
          .get('/api/tasks?limit=25')
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(mgrAll.status, 200)
        assert.equal(mgrAll.body.pagination.totalItems, 13)
        assert.equal(mgrAll.body.tasks.length, 13)
        assert.ok(
          !mgrAll.body.tasks.some((t) => t.taskKey.startsWith('LEGC-')),
        )

        // 3. Member Priya sees only FINX (6) + HLTH (4) = 10 tasks; RETL is excluded
        const priyaAll = await request(app)
          .get('/api/tasks?limit=25')
          .set('Authorization', `Bearer ${priyaToken}`)
        assert.equal(priyaAll.status, 200)
        assert.equal(priyaAll.body.pagination.totalItems, 10)
        assert.ok(
          !priyaAll.body.tasks.some((t) => t.taskKey.startsWith('RETL-')),
        )

        // Member Marcus sees only FINX (6) + RETL (3) = 9 tasks; HLTH is excluded
        const marcusAll = await request(app)
          .get('/api/tasks?limit=25')
          .set('Authorization', `Bearer ${marcusToken}`)
        assert.equal(marcusAll.status, 200)
        assert.equal(marcusAll.body.pagination.totalItems, 9)
        assert.ok(
          !marcusAll.body.tasks.some((t) => t.taskKey.startsWith('HLTH-')),
        )

        // 4. Member Kiran with zero project memberships receives an empty result
        const kiranRes = await request(app)
          .get('/api/tasks')
          .set('Authorization', `Bearer ${kiranToken}`)
        assert.equal(kiranRes.status, 200)
        assert.deepEqual(kiranRes.body.tasks, [])
        assert.equal(kiranRes.body.pagination.totalItems, 0)
        assert.equal(kiranRes.body.pagination.totalPages, 1)

        // 23. Unauthorized or archived project filter cannot expose restricted data
        const priyaForcedRetl = await request(app)
          .get(`/api/tasks?project=${SEED_PROJECT_IDS.RETL_ACTIVE}`)
          .set('Authorization', `Bearer ${priyaToken}`)
        assert.equal(priyaForcedRetl.status, 200)
        assert.equal(priyaForcedRetl.body.pagination.totalItems, 0)
        assert.deepEqual(priyaForcedRetl.body.tasks, [])

        const mgrForcedArchivedLegc = await request(app)
          .get(`/api/tasks?project=${SEED_PROJECT_IDS.LEGC_ARCHIVED}`)
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(mgrForcedArchivedLegc.status, 200)
        assert.equal(mgrForcedArchivedLegc.body.pagination.totalItems, 0)
        assert.deepEqual(mgrForcedArchivedLegc.body.tasks, [])

        // 6. Soft-deleted tasks excluded from discovery
        const tempCreate = await request(app)
          .post(`/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/tasks`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            title: 'Temporary soft-delete discovery target',
            priority: TASK_PRIORITIES.LOW,
          })
        assert.equal(tempCreate.status, 201)
        softDeletedTaskId = tempCreate.body.task._id

        const beforeDeleteList = await request(app)
          .get('/api/tasks?limit=25')
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(beforeDeleteList.body.pagination.totalItems, 14)

        const delRes = await request(app)
          .delete(`/api/tasks/${softDeletedTaskId}`)
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(delRes.status, 200)

        const afterDeleteList = await request(app)
          .get('/api/tasks?limit=25')
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(afterDeleteList.body.pagination.totalItems, 13)
        assert.ok(
          !afterDeleteList.body.tasks.some((t) => t._id === softDeletedTaskId),
        )

        // 7. Case-insensitive title search ("fHiR" matches HLTH-1 and HLTH-4)
        const titleSearch = await request(app)
          .get('/api/tasks')
          .query({ search: '  fHiR  ', limit: 25 })
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(titleSearch.status, 200)
        assert.deepEqual(
          titleSearch.body.tasks.map((t) => t.taskKey).sort(),
          ['HLTH-1', 'HLTH-4'],
        )

        // 8. Case-insensitive description search ("EXPONENTIAL BACKOFF" only in RETL-2 description)
        const descSearch = await request(app)
          .get('/api/tasks')
          .query({ search: 'EXPONENTIAL BACKOFF', limit: 25 })
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(descSearch.status, 200)
        assert.deepEqual(
          descSearch.body.tasks.map((t) => t.taskKey),
          ['RETL-2'],
        )

        // 24. Search regex special characters handled safely (escaped literal match, never regex wildcard or crash)
        const wildcardInjection = await request(app)
          .get('/api/tasks')
          .query({ search: '.*+?^${}()|[]\\', limit: 25 })
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(wildcardInjection.status, 200)
        assert.equal(wildcardInjection.body.pagination.totalItems, 0)

        const slashLiteral = await request(app)
          .get('/api/tasks')
          .query({ search: 'RPO/RTO', limit: 25 })
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(slashLiteral.status, 200)
        assert.deepEqual(
          slashLiteral.body.tasks.map((t) => t.taskKey),
          ['HLTH-4'],
        )

        // 9. Project filter
        const finxOnly = await request(app)
          .get(`/api/tasks?project=${SEED_PROJECT_IDS.FINX_ACTIVE}&limit=25`)
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(finxOnly.body.pagination.totalItems, 6)
        assert.ok(finxOnly.body.tasks.every((t) => t.taskKey.startsWith('FINX-')))

        // 10. Status filter
        const blockedOnly = await request(app)
          .get('/api/tasks')
          .query({ status: TASK_STATUSES.BLOCKED, limit: 25 })
          .set('Authorization', `Bearer ${managerToken}`)
        assert.deepEqual(
          blockedOnly.body.tasks.map((t) => t.taskKey),
          ['FINX-3'],
        )

        // 11. Assignee filter (specific user + "unassigned")
        const unassignedOnly = await request(app)
          .get('/api/tasks?assignee=unassigned&limit=25')
          .set('Authorization', `Bearer ${managerToken}`)
        assert.deepEqual(
          unassignedOnly.body.tasks.map((t) => t.taskKey),
          ['HLTH-4'],
        )

        const sofiaAssigned = await request(app)
          .get(`/api/tasks?assignee=${SEED_USER_IDS.SOFIA_MEMBER}&limit=25`)
          .set('Authorization', `Bearer ${managerToken}`)
        assert.deepEqual(
          sofiaAssigned.body.tasks.map((t) => t.taskKey).sort(),
          ['HLTH-1', 'HLTH-2', 'HLTH-3', 'RETL-1'],
        )

        // 12. Priority filter
        const urgentOnly = await request(app)
          .get(`/api/tasks?priority=${TASK_PRIORITIES.URGENT}&limit=25`)
          .set('Authorization', `Bearer ${managerToken}`)
        assert.deepEqual(
          urgentOnly.body.tasks.map((t) => t.taskKey).sort(),
          ['FINX-2', 'HLTH-2'],
        )

        // 13. Overdue filter excludes Done tasks (FINX-1, HLTH-1, FINX-6, RETL-3) and null due dates (HLTH-4, RETL-2)
        const overdueOnly = await request(app)
          .get('/api/tasks?overdue=true&limit=25')
          .set('Authorization', `Bearer ${managerToken}`)
        assert.deepEqual(
          overdueOnly.body.tasks.map((t) => t.taskKey).sort(),
          ['FINX-2', 'FINX-3', 'HLTH-2', 'RETL-1'],
        )

        // Combining status=Done with overdue=true must return 0 matches
        const doneAndOverdue = await request(app)
          .get('/api/tasks')
          .query({ status: TASK_STATUSES.DONE, overdueOnly: 'true' })
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(doneAndOverdue.body.pagination.totalItems, 0)

        // 14. Multiple filters combined correctly
        const combined = await request(app)
          .get('/api/tasks')
          .query({
            project: SEED_PROJECT_IDS.FINX_ACTIVE,
            assignee: SEED_USER_IDS.PRIYA_MEMBER,
            priority: TASK_PRIORITIES.URGENT,
            overdue: 'true',
            search: 'checksum',
          })
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(combined.status, 200)
        assert.deepEqual(
          combined.body.tasks.map((t) => t.taskKey),
          ['FINX-2'],
        )
      },
    )

    it(
      '15–22. sorts deterministically on the server (dueDate NULLS LAST, business priority order, updatedAt), paginates without duplicates, handles empty/out-of-range pages, and rejects invalid query params',
      { timeout: 20000 },
      async () => {
        assertConnectedToIsolatedTestDb()

        // 15 & 16. Due-date ascending AND descending both keep null due dates (HLTH-4, RETL-2) strictly LAST
        const dueAsc = await request(app)
          .get('/api/tasks?sortBy=dueDate&sortOrder=asc&limit=25')
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(dueAsc.status, 200)
        assert.deepEqual(
          dueAsc.body.tasks.slice(-2).map((t) => t.taskKey),
          ['HLTH-4', 'RETL-2'],
        )
        const nonNullAsc = dueAsc.body.tasks.slice(0, -2)
        for (let i = 0; i < nonNullAsc.length - 1; i += 1) {
          assert.ok(
            new Date(nonNullAsc[i].dueDate).getTime() <=
              new Date(nonNullAsc[i + 1].dueDate).getTime(),
          )
        }

        const dueDesc = await request(app)
          .get('/api/tasks?sortBy=dueDate&sortOrder=desc&limit=25')
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(dueDesc.status, 200)
        assert.deepEqual(
          dueDesc.body.tasks.slice(-2).map((t) => t.taskKey),
          ['HLTH-4', 'RETL-2'],
        )
        const nonNullDesc = dueDesc.body.tasks.slice(0, -2)
        for (let i = 0; i < nonNullDesc.length - 1; i += 1) {
          assert.ok(
            new Date(nonNullDesc[i].dueDate).getTime() >=
              new Date(nonNullDesc[i + 1].dueDate).getTime(),
          )
        }

        // 17. Business-priority sorting (urgent > high > medium > low, NOT alphabetical)
        const prioDesc = await request(app)
          .get('/api/tasks?sortBy=priority&sortOrder=desc&limit=25')
          .set('Authorization', `Bearer ${managerToken}`)
        const weightMap = { low: 1, medium: 2, high: 3, urgent: 4 }
        const descWeights = prioDesc.body.tasks.map(
          (t) => weightMap[t.priority],
        )
        assert.equal(descWeights[0], 4)
        assert.equal(descWeights[descWeights.length - 1], 1)
        for (let i = 0; i < descWeights.length - 1; i += 1) {
          assert.ok(descWeights[i] >= descWeights[i + 1])
        }

        const prioAsc = await request(app)
          .get('/api/tasks?sortBy=priority&sortOrder=asc&limit=25')
          .set('Authorization', `Bearer ${managerToken}`)
        const ascWeights = prioAsc.body.tasks.map((t) => weightMap[t.priority])
        assert.equal(ascWeights[0], 1)
        assert.equal(ascWeights[ascWeights.length - 1], 4)
        for (let i = 0; i < ascWeights.length - 1; i += 1) {
          assert.ok(ascWeights[i] <= ascWeights[i + 1])
        }

        // 18. Last-updated sorting in both directions
        const updDesc = await request(app)
          .get('/api/tasks?sortBy=updatedAt&sortOrder=desc&limit=25')
          .set('Authorization', `Bearer ${managerToken}`)
        for (let i = 0; i < updDesc.body.tasks.length - 1; i += 1) {
          assert.ok(
            new Date(updDesc.body.tasks[i].updatedAt).getTime() >=
              new Date(updDesc.body.tasks[i + 1].updatedAt).getTime(),
          )
        }

        const updAsc = await request(app)
          .get('/api/tasks?sortBy=updatedAt&sortOrder=asc&limit=25')
          .set('Authorization', `Bearer ${managerToken}`)
        for (let i = 0; i < updAsc.body.tasks.length - 1; i += 1) {
          assert.ok(
            new Date(updAsc.body.tasks[i].updatedAt).getTime() <=
              new Date(updAsc.body.tasks[i + 1].updatedAt).getTime(),
          )
        }

        // 19 & 20. Stable server-side pagination without duplicates & accurate totalItems before pagination
        const [p1, p2, p3] = await Promise.all([
          request(app)
            .get('/api/tasks?page=1&limit=5&sortBy=priority&sortOrder=desc')
            .set('Authorization', `Bearer ${managerToken}`),
          request(app)
            .get('/api/tasks?page=2&limit=5&sortBy=priority&sortOrder=desc')
            .set('Authorization', `Bearer ${managerToken}`),
          request(app)
            .get('/api/tasks?page=3&limit=5&sortBy=priority&sortOrder=desc')
            .set('Authorization', `Bearer ${managerToken}`),
        ])
        assert.equal(p1.body.pagination.totalItems, 13)
        assert.equal(p1.body.pagination.totalPages, 3)
        assert.equal(p1.body.pagination.hasPrevPage, false)
        assert.equal(p1.body.pagination.hasNextPage, true)
        assert.equal(p1.body.tasks.length, 5)
        assert.equal(p2.body.tasks.length, 5)
        assert.equal(p3.body.tasks.length, 3)
        assert.equal(p3.body.pagination.hasPrevPage, true)
        assert.equal(p3.body.pagination.hasNextPage, false)

        const pagedKeys = [
          ...p1.body.tasks,
          ...p2.body.tasks,
          ...p3.body.tasks,
        ].map((t) => t.taskKey)
        assert.equal(new Set(pagedKeys).size, 13)
        assert.deepEqual(
          pagedKeys,
          prioDesc.body.tasks.map((t) => t.taskKey),
        )

        // 21. Empty results and out-of-range pages
        const emptySearch = await request(app)
          .get('/api/tasks?search=no-matching-task-xyz-987')
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(emptySearch.status, 200)
        assert.deepEqual(emptySearch.body.tasks, [])
        assert.equal(emptySearch.body.pagination.totalItems, 0)
        assert.equal(emptySearch.body.pagination.page, 1)
        assert.equal(emptySearch.body.pagination.totalPages, 1)
        assert.equal(emptySearch.body.pagination.hasNextPage, false)

        const outOfRangePage = await request(app)
          .get('/api/tasks?page=9&limit=5')
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(outOfRangePage.status, 200)
        assert.deepEqual(outOfRangePage.body.tasks, [])
        assert.equal(outOfRangePage.body.pagination.totalItems, 13)
        assert.equal(outOfRangePage.body.pagination.page, 9)
        assert.equal(outOfRangePage.body.pagination.totalPages, 3)
        assert.equal(outOfRangePage.body.pagination.hasPrevPage, true)
        assert.equal(outOfRangePage.body.pagination.hasNextPage, false)

        // 22. Invalid query parameter rejection (spoofed identity, bad IDs, bad enums, bad pagination bounds)
        const invalidQueries = [
          `/api/tasks?userId=${SEED_USER_IDS.AARAV_MANAGER}`,
          '/api/tasks?role=manager',
          '/api/tasks?unknownParam=1',
          '/api/tasks?project=not-an-objectid',
          '/api/tasks?assignee=not-an-objectid',
          '/api/tasks?status=NotAStatus',
          '/api/tasks?priority=super-urgent',
          '/api/tasks?overdue=maybe',
          '/api/tasks?sortBy=title',
          '/api/tasks?sortOrder=sideways',
          '/api/tasks?page=0',
          '/api/tasks?page=-2',
          '/api/tasks?limit=0',
          '/api/tasks?limit=101',
          '/api/tasks?limit=abc',
        ]
        for (const badUrl of invalidQueries) {
          const res = await request(app)
            .get(badUrl)
            .set('Authorization', `Bearer ${managerToken}`)
          assert.equal(res.status, 400, `Expected 400 for ${badUrl}`)
        }
      },
    )

    it(
      '25–29, 35–39. executes bulk status transitions & UNBLOCK exact restoration, partial-success batching, blocker/archived/deleted/unauthorized rejections without leaking restricted details, duplicate ID deduplication, and per-task transaction rollback',
      { timeout: 30000 },
      async () => {
        assertConnectedToIsolatedTestDb()

        // Unauthenticated bulk rejected
        assert.equal(
          (
            await request(app)
              .post('/api/tasks/bulk')
              .send({
                taskIds: [SEED_TASK_IDS.FINX_5],
                action: 'status',
                status: TASK_STATUSES.IN_PROGRESS,
              })
          ).status,
          401,
        )

        // 38. Invalid bulk requests rejected cleanly
        assert.equal(
          (
            await request(app)
              .post('/api/tasks/bulk')
              .set('Authorization', `Bearer ${managerToken}`)
              .send({ taskIds: [], action: 'status', status: 'In Progress' })
          ).status,
          400,
        )
        assert.equal(
          (
            await request(app)
              .post('/api/tasks/bulk')
              .set('Authorization', `Bearer ${managerToken}`)
              .send({
                taskIds: ['bad-id'],
                action: 'status',
                status: 'In Progress',
              })
          ).status,
          400,
        )
        assert.equal(
          (
            await request(app)
              .post('/api/tasks/bulk')
              .set('Authorization', `Bearer ${managerToken}`)
              .send({
                taskIds: [SEED_TASK_IDS.FINX_5],
                action: 'status',
                status: 'In Progress',
                actor: SEED_USER_IDS.PRIYA_MEMBER,
              })
          ).status,
          400,
        )

        const oversizedIds = Array.from(
          { length: MAX_BULK_TASK_IDS + 1 },
          (_, i) =>
            `67570000000000000009${String(i + 1).padStart(4, '0')}`,
        )
        const overLimitRes = await request(app)
          .post('/api/tasks/bulk')
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            taskIds: oversizedIds,
            action: 'status',
            status: TASK_STATUSES.IN_PROGRESS,
          })
        assert.equal(overLimitRes.status, 400)
        assert.equal(overLimitRes.body.error.code, 'BULK_LIMIT_EXCEEDED')

        // 25 & 38. Successful bulk status update + duplicate taskIds deduplicated safely
        const finx5EventsBefore = (
          await request(app)
            .get(`/api/tasks/${SEED_TASK_IDS.FINX_5}/timeline`)
            .set('Authorization', `Bearer ${managerToken}`)
        ).body.events.length

        const startBulk = await request(app)
          .post('/api/tasks/bulk')
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            taskIds: [
              SEED_TASK_IDS.FINX_5,
              SEED_TASK_IDS.FINX_5, // duplicate ID must be deduplicated
              SEED_TASK_IDS.RETL_2,
            ],
            action: 'status',
            status: TASK_STATUSES.IN_PROGRESS,
          })
        assert.equal(startBulk.status, 200)
        assert.equal(startBulk.body.summary.totalRequested, 2)
        assert.equal(startBulk.body.summary.succeededCount, 2)
        assert.equal(startBulk.body.summary.failedCount, 0)

        // 35. Verify exactly 1 status timeline event was appended to FINX-5
        const finx5EventsAfterStart = (
          await request(app)
            .get(`/api/tasks/${SEED_TASK_IDS.FINX_5}/timeline`)
            .set('Authorization', `Bearer ${managerToken}`)
        ).body.events
        assert.equal(finx5EventsAfterStart.length, finx5EventsBefore + 1)
        assert.equal(
          finx5EventsAfterStart[finx5EventsAfterStart.length - 1].newValue,
          TASK_STATUSES.IN_PROGRESS,
        )

        // 37. No-op bulk status update (already In Progress) rejected without adding timeline events
        const noopStatus = await request(app)
          .post('/api/tasks/bulk')
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            taskIds: [SEED_TASK_IDS.FINX_5],
            action: 'status',
            status: TASK_STATUSES.IN_PROGRESS,
          })
        assert.equal(noopStatus.body.summary.succeededCount, 0)
        assert.equal(noopStatus.body.summary.failedCount, 1)
        const finx5EventsAfterNoop = (
          await request(app)
            .get(`/api/tasks/${SEED_TASK_IDS.FINX_5}/timeline`)
            .set('Authorization', `Bearer ${managerToken}`)
        ).body.events
        assert.equal(finx5EventsAfterNoop.length, finx5EventsBefore + 1)

        // 25b. Bulk UNBLOCK restores exact blockedFromStatus (In Progress on FINX-3, In Review on FINX-4)
        await request(app)
          .patch(`/api/tasks/${SEED_TASK_IDS.FINX_4}/status`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({ status: TASK_STATUSES.BLOCKED })

        const unblockRes = await request(app)
          .post('/api/tasks/bulk')
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            taskIds: [SEED_TASK_IDS.FINX_3, SEED_TASK_IDS.FINX_4],
            action: 'status',
            status: 'UNBLOCK',
          })
        assert.equal(unblockRes.status, 200)
        assert.equal(unblockRes.body.summary.succeededCount, 2)
        assert.equal(
          (
            await request(app)
              .get(`/api/tasks/${SEED_TASK_IDS.FINX_3}`)
              .set('Authorization', `Bearer ${managerToken}`)
          ).body.task.status,
          TASK_STATUSES.IN_PROGRESS,
        )
        assert.equal(
          (
            await request(app)
              .get(`/api/tasks/${SEED_TASK_IDS.FINX_4}`)
              .set('Authorization', `Bearer ${managerToken}`)
          ).body.task.status,
          TASK_STATUSES.IN_REVIEW,
        )

        // 26, 27, 29, 35 & 36. Partial-success mixed batch to Done:
        // Move HLTH-3 (blocked by unfinished HLTH-2) to In Review first
        await request(app)
          .patch(`/api/tasks/${SEED_TASK_IDS.HLTH_3}/status`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({ status: TASK_STATUSES.IN_REVIEW })

        const hlth3EventsBefore = (
          await request(app)
            .get(`/api/tasks/${SEED_TASK_IDS.HLTH_3}/timeline`)
            .set('Authorization', `Bearer ${managerToken}`)
        ).body.events.length
        const hlth4EventsBefore = (
          await request(app)
            .get(`/api/tasks/${SEED_TASK_IDS.HLTH_4}/timeline`)
            .set('Authorization', `Bearer ${managerToken}`)
        ).body.events.length

        const mixedDone = await request(app)
          .post('/api/tasks/bulk')
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            taskIds: [
              SEED_TASK_IDS.FINX_4, // In Review, blocker FINX-1 Done -> SUCCEEDS
              SEED_TASK_IDS.HLTH_2, // In Review, blocker HLTH-1 Done -> SUCCEEDS
              SEED_TASK_IDS.HLTH_3, // In Review, blocker HLTH-2 unfinished pre-batch -> FAILS
              SEED_TASK_IDS.HLTH_4, // Backlog -> Done illegal -> FAILS
              SEED_TASK_IDS.LEGC_2, // Archived project -> FAILS
              softDeletedTaskId, // Soft-deleted task -> FAILS
              softDeletedTaskId.toUpperCase(), // Same ObjectId, still one result
            ],
            action: 'status',
            status: TASK_STATUSES.DONE,
          })
        assert.equal(mixedDone.status, 200)
        assert.equal(mixedDone.body.summary.totalRequested, 6)
        assert.equal(mixedDone.body.summary.succeededCount, 2)
        assert.equal(mixedDone.body.summary.failedCount, 4)

        const resById = new Map(
          mixedDone.body.results.map((r) => [r.taskId, r]),
        )
        assert.equal(resById.get(SEED_TASK_IDS.FINX_4).success, true)
        assert.equal(resById.get(SEED_TASK_IDS.HLTH_2).success, true)
        assert.equal(resById.get(SEED_TASK_IDS.HLTH_3).success, false)
        assert.match(resById.get(SEED_TASK_IDS.HLTH_3).reason, /HLTH-2/)
        assert.equal(resById.get(SEED_TASK_IDS.HLTH_4).success, false)
        assert.match(
          resById.get(SEED_TASK_IDS.HLTH_4).reason,
          /Illegal status transition/i,
        )
        assert.equal(resById.get(SEED_TASK_IDS.LEGC_2).success, false)
        assert.match(resById.get(SEED_TASK_IDS.LEGC_2).reason, /archived/i)
        assert.equal(resById.get(softDeletedTaskId).success, false)
        assert.match(resById.get(softDeletedTaskId).reason, /Deleted tasks/i)

        // 36. Failed tasks emitted ZERO new timeline events
        assert.equal(
          (
            await request(app)
              .get(`/api/tasks/${SEED_TASK_IDS.HLTH_3}/timeline`)
              .set('Authorization', `Bearer ${managerToken}`)
          ).body.events.length,
          hlth3EventsBefore,
        )
        assert.equal(
          (
            await request(app)
              .get(`/api/tasks/${SEED_TASK_IDS.HLTH_4}/timeline`)
              .set('Authorization', `Bearer ${managerToken}`)
          ).body.events.length,
          hlth4EventsBefore,
        )

        // 28. Unauthorized task mutation rejected independently WITHOUT exposing restricted taskKey or title
        const priyaMixedAuth = await request(app)
          .post('/api/tasks/bulk')
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({
            taskIds: [SEED_TASK_IDS.HLTH_4, SEED_TASK_IDS.RETL_1],
            action: 'status',
            status: TASK_STATUSES.IN_PROGRESS,
          })
        assert.equal(priyaMixedAuth.status, 200)
        assert.equal(priyaMixedAuth.body.summary.succeededCount, 1)
        assert.equal(priyaMixedAuth.body.summary.failedCount, 1)

        const unauthorizedItem = priyaMixedAuth.body.results.find(
          (r) => r.taskId === SEED_TASK_IDS.RETL_1,
        )
        assert.equal(unauthorizedItem.success, false)
        assert.equal(unauthorizedItem.code, 'TASK_NOT_FOUND')
        assert.equal(unauthorizedItem.taskKey, 'Unavailable')
        assert.equal(unauthorizedItem.title, 'Unavailable task')
        const serializedAuthBody = JSON.stringify(priyaMixedAuth.body)
        assert.ok(!serializedAuthBody.includes('RETL-1'))
        assert.ok(
          !serializedAuthBody.includes(
            'Calibrate holiday demand anomaly thresholds',
          ),
        )

        // 39. Per-task ACID transaction rollback without losing sibling successful task updates
        const hlth4EventsPreRollback = (
          await request(app)
            .get(`/api/tasks/${SEED_TASK_IDS.HLTH_4}/timeline`)
            .set('Authorization', `Bearer ${managerToken}`)
        ).body.events.length
        const finx5EventsPreRollback = (
          await request(app)
            .get(`/api/tasks/${SEED_TASK_IDS.FINX_5}/timeline`)
            .set('Authorization', `Bearer ${managerToken}`)
        ).body.events.length

        const txRollbackReport = await bulkUpdateTasksService(
          {
            taskIds: [SEED_TASK_IDS.HLTH_4, SEED_TASK_IDS.FINX_5],
            action: 'status',
            status: TASK_STATUSES.IN_REVIEW,
          },
          managerUser,
          {
            async _afterTaskWriteHook(taskDoc) {
              if (String(taskDoc._id) === SEED_TASK_IDS.HLTH_4) {
                throw new Error(
                  'Simulated timeline persistence crash on HLTH-4',
                )
              }
            },
          },
        )
        assert.equal(txRollbackReport.summary.succeededCount, 1)
        assert.equal(txRollbackReport.summary.failedCount, 1)

        // HLTH-4 rolled back to In Progress with zero new events, while FINX-5 committed In Review + 1 event!
        const hlth4AfterRollback = (
          await request(app)
            .get(`/api/tasks/${SEED_TASK_IDS.HLTH_4}`)
            .set('Authorization', `Bearer ${managerToken}`)
        ).body.task
        const finx5AfterCommit = (
          await request(app)
            .get(`/api/tasks/${SEED_TASK_IDS.FINX_5}`)
            .set('Authorization', `Bearer ${managerToken}`)
        ).body.task
        assert.equal(hlth4AfterRollback.status, TASK_STATUSES.IN_PROGRESS)
        assert.equal(finx5AfterCommit.status, TASK_STATUSES.IN_REVIEW)
        assert.equal(
          (
            await request(app)
              .get(`/api/tasks/${SEED_TASK_IDS.HLTH_4}/timeline`)
              .set('Authorization', `Bearer ${managerToken}`)
          ).body.events.length,
          hlth4EventsPreRollback,
        )
        assert.equal(
          (
            await request(app)
              .get(`/api/tasks/${SEED_TASK_IDS.FINX_5}/timeline`)
              .set('Authorization', `Bearer ${managerToken}`)
          ).body.events.length,
          finx5EventsPreRollback + 1,
        )

        const reopenedBlocker = await bulkUpdateTasksService(
          {
            taskIds: [SEED_TASK_IDS.FINX_5, SEED_TASK_IDS.HLTH_3],
            action: 'status',
            status: TASK_STATUSES.DONE,
          },
          managerUser,
          {
            async _afterTaskWriteHook(taskDoc) {
              if (String(taskDoc._id) === SEED_TASK_IDS.FINX_5) {
                const reopen = await request(app)
                  .patch('/api/tasks/' + SEED_TASK_IDS.HLTH_2 + '/status')
                  .set('Authorization', 'Bearer ' + managerToken)
                  .send({ status: TASK_STATUSES.IN_PROGRESS })
                assert.equal(reopen.status, 200)
              }
            },
          },
        )
        assert.equal(reopenedBlocker.results[0].success, true)
        assert.equal(reopenedBlocker.results[1].code, 'UNFINISHED_DEPENDENCIES')
        assert.equal(await TaskEvent.countDocuments({ task: SEED_TASK_IDS.HLTH_3 }), hlth3EventsBefore)
      },
    )

    it(
      '30–34 & 37. executes bulk assignee updates (add/remove/replace), rejects non-project assignees, updates and clears due dates, and enforces dueDateRevision + alertDismissals reset rules',
      { timeout: 25000 },
      async () => {
        assertConnectedToIsolatedTestDb()

        // 30 & 31. Bulk assignee ADD: Sofia is in HLTH (HLTH-4 succeeds) and NOT in FINX (FINX-5 fails)
        const mixedAddAssignees = await request(app)
          .post('/api/tasks/bulk')
          .set('Authorization', `Bearer ${priyaToken}`)
          .send({
            taskIds: [SEED_TASK_IDS.HLTH_4, SEED_TASK_IDS.FINX_5],
            action: 'assignees',
            mode: 'add',
            userIds: [SEED_USER_IDS.SOFIA_MEMBER],
          })
        assert.equal(mixedAddAssignees.status, 200)
        assert.equal(mixedAddAssignees.body.summary.succeededCount, 1)
        assert.equal(mixedAddAssignees.body.summary.failedCount, 1)
        const addById = new Map(
          mixedAddAssignees.body.results.map((r) => [r.taskId, r]),
        )
        assert.equal(addById.get(SEED_TASK_IDS.HLTH_4).success, true)
        assert.equal(addById.get(SEED_TASK_IDS.FINX_5).success, false)
        assert.match(
          addById.get(SEED_TASK_IDS.FINX_5).reason,
          /Sofia Chen.*FINX/,
        )

        // Bulk assignee REMOVE preserves co-assignees (remove Marcus from FINX-2, keeping Priya)
        const removeMarcus = await request(app)
          .post('/api/tasks/bulk')
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            taskIds: [SEED_TASK_IDS.FINX_2],
            action: 'assignees',
            mode: 'remove',
            userIds: [SEED_USER_IDS.MARCUS_MEMBER],
          })
        assert.equal(removeMarcus.body.summary.succeededCount, 1)
        const finx2AfterRemove = (
          await request(app)
            .get(`/api/tasks/${SEED_TASK_IDS.FINX_2}`)
            .set('Authorization', `Bearer ${managerToken}`)
        ).body.task
        assert.deepEqual(finx2AfterRemove.assignees, [
          SEED_USER_IDS.PRIYA_MEMBER,
        ])

        // Bulk assignee REPLACE (including replace with [] to clear assignees)
        const replaceClear = await request(app)
          .post('/api/tasks/bulk')
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            taskIds: [SEED_TASK_IDS.HLTH_4],
            action: 'assignees',
            mode: 'replace',
            userIds: [],
          })
        assert.equal(replaceClear.body.summary.succeededCount, 1)
        assert.deepEqual(
          (
            await request(app)
              .get(`/api/tasks/${SEED_TASK_IDS.HLTH_4}`)
              .set('Authorization', `Bearer ${managerToken}`)
          ).body.task.assignees,
          [],
        )

        // 32 & 34. Bulk due-date update increments dueDateRevision and clears alertDismissals on FINX-3
        const finx3Before = (
          await request(app)
            .get(`/api/tasks/${SEED_TASK_IDS.FINX_3}`)
            .set('Authorization', `Bearer ${managerToken}`)
        ).body.task
        assert.equal(finx3Before.dueDateRevision, 0)
        assert.equal(finx3Before.alertDismissals.length, 1)

        const setDueRes = await request(app)
          .post('/api/tasks/bulk')
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            taskIds: [SEED_TASK_IDS.FINX_3, SEED_TASK_IDS.HLTH_4],
            action: 'dueDate',
            dueDate: '2026-12-28',
          })
        assert.equal(setDueRes.status, 200)
        assert.equal(setDueRes.body.summary.succeededCount, 2)

        const finx3AfterSet = (
          await request(app)
            .get(`/api/tasks/${SEED_TASK_IDS.FINX_3}`)
            .set('Authorization', `Bearer ${managerToken}`)
        ).body.task
        assert.equal(finx3AfterSet.dueDate, '2026-12-28T18:00:00.000Z')
        assert.equal(finx3AfterSet.dueDateRevision, 1)
        assert.equal(finx3AfterSet.alertDismissals.length, 0)

        // 34 & 37. No-op bulk dueDate (same date) does NOT increment dueDateRevision or create timeline events
        const finx3EventsBeforeNoopDue = (
          await request(app)
            .get(`/api/tasks/${SEED_TASK_IDS.FINX_3}/timeline`)
            .set('Authorization', `Bearer ${managerToken}`)
        ).body.events.length

        const noopDueRes = await request(app)
          .post('/api/tasks/bulk')
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            taskIds: [SEED_TASK_IDS.FINX_3],
            action: 'dueDate',
            dueDate: '2026-12-28',
          })
        assert.equal(noopDueRes.body.summary.succeededCount, 0)
        assert.equal(noopDueRes.body.summary.failedCount, 1)

        const finx3AfterNoopDue = (
          await request(app)
            .get(`/api/tasks/${SEED_TASK_IDS.FINX_3}`)
            .set('Authorization', `Bearer ${managerToken}`)
        ).body.task
        assert.equal(finx3AfterNoopDue.dueDateRevision, 1)
        assert.equal(
          (
            await request(app)
              .get(`/api/tasks/${SEED_TASK_IDS.FINX_3}/timeline`)
              .set('Authorization', `Bearer ${managerToken}`)
          ).body.events.length,
          finx3EventsBeforeNoopDue,
        )

        // 33. Bulk clearing due dates (`dueDate: null`)
        const clearDueRes = await request(app)
          .post('/api/tasks/bulk')
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            taskIds: [SEED_TASK_IDS.HLTH_4, SEED_TASK_IDS.RETL_2], // RETL-2 already null -> partial success (1 ok, 1 no-op)
            action: 'dueDate',
            dueDate: null,
          })
        assert.equal(clearDueRes.status, 200)
        assert.equal(clearDueRes.body.summary.succeededCount, 1)
        assert.equal(clearDueRes.body.summary.failedCount, 1)
        assert.equal(
          (
            await request(app)
              .get(`/api/tasks/${SEED_TASK_IDS.HLTH_4}`)
              .set('Authorization', `Bearer ${managerToken}`)
          ).body.task.dueDate,
          null,
        )
      },
    )

    it(
      '40–48. exports filtered and sorted tasks across all pages as RFC-4180 CSV with download headers, RBAC/archive/soft-delete scoping, escaping, formula-injection protection, and empty-result handling',
      { timeout: 25000 },
      async () => {
        assertConnectedToIsolatedTestDb()

        // 40. Export requires authentication
        assert.equal(
          (await request(app).get('/api/tasks/export/csv')).status,
          401,
        )

        // Create a task with commas, quotes, multiline text, and leading formula injection payload
        const formulaTaskRes = await request(app)
          .post(`/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/tasks`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            title: '=2+5, "Quoted" CSV Security Task',
            description: 'First line, comma\nSecond line with "quotes"',
            priority: TASK_PRIORITIES.URGENT,
          })
        assert.equal(formulaTaskRes.status, 201)
        const formulaTaskKey = formulaTaskRes.body.task.taskKey

        // 43, 44, 45, 46 & 48. Manager export with page=1&limit=2 STILL exports ALL 14 matching tasks across all pages
        const mgrCsvRes = await request(app)
          .get(
            '/api/tasks/export/csv?page=1&limit=2&sortBy=priority&sortOrder=desc',
          )
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(mgrCsvRes.status, 200)
        assert.match(mgrCsvRes.headers['content-type'], /^text\/csv/i)
        assert.match(
          mgrCsvRes.headers['content-disposition'],
          /^attachment; filename="taskflow-tasks-\d{4}-\d{2}-\d{2}\.csv"$/,
        )
        assert.equal(mgrCsvRes.headers['x-exported-count'], '14')
        assert.equal(mgrCsvRes.headers['cache-control'], 'no-store')

        const expectedHeader = CSV_HEADERS.join(',')
        assert.ok(mgrCsvRes.text.startsWith(`${expectedHeader}\r\n`))
        assert.ok(
          mgrCsvRes.text.includes(
            `${formulaTaskKey},FINX,FinTech Client Portal Redesign,"'=2+5, ""Quoted"" CSV Security Task","First line, comma\nSecond line with ""quotes"""`,
          ),
        )
        // Archived LEGC and soft-deleted tasks excluded; zero passwordHash/secrets leaked
        assert.ok(!mgrCsvRes.text.includes('LEGC-1'))
        assert.ok(!mgrCsvRes.text.includes('LEGC-2'))
        assert.ok(
          !mgrCsvRes.text.includes('Temporary soft-delete discovery target'),
        )
        assert.ok(!mgrCsvRes.text.includes('passwordHash'))
        assert.ok(!mgrCsvRes.text.includes('$2b$'))

        // 41 & 42. Member Priya filtered export matches discovery filters/sorting & excludes RETL tasks
        const priyaDiscovery = await request(app)
          .get('/api/tasks?priority=urgent&sortBy=updatedAt&sortOrder=desc')
          .set('Authorization', `Bearer ${priyaToken}`)
        const priyaCsv = await request(app)
          .get(
            '/api/tasks/export/csv?priority=urgent&sortBy=updatedAt&sortOrder=desc&page=1&limit=1',
          )
          .set('Authorization', `Bearer ${priyaToken}`)
        assert.equal(priyaCsv.status, 200)
        assert.equal(
          Number(priyaCsv.headers['x-exported-count']),
          priyaDiscovery.body.pagination.totalItems,
        )
        assert.ok(!priyaCsv.text.includes('RETL-'))

        const csvDataLines = priyaCsv.text.trim().split('\r\n').slice(1)
        const exportedKeysInOrder = csvDataLines.map(
          (line) => line.split(',')[0],
        )
        assert.deepEqual(
          exportedKeysInOrder,
          priyaDiscovery.body.tasks.map((t) => t.taskKey),
        )

        // Frontend alias `/api/tasks/export` behaves identically
        const aliasCsv = await request(app)
          .get('/api/tasks/export?priority=urgent')
          .set('Authorization', `Bearer ${priyaToken}`)
        assert.equal(aliasCsv.status, 200)
        assert.match(aliasCsv.headers['content-type'], /^text\/csv/i)

        const searchParams = {
          search: 'fHiR',
          project: SEED_PROJECT_IDS.HLTH_ACTIVE,
          sortBy: 'dueDate',
          sortOrder: 'desc',
        }
        const filteredList = await request(app)
          .get('/api/tasks')
          .query(searchParams)
          .set('Authorization', 'Bearer ' + priyaToken)
        assert.equal(filteredList.status, 200)
        assert.equal(filteredList.body.pagination.totalItems, 2)

        const filteredExport = await request(app)
          .get('/api/tasks/export/csv')
          .query({ ...searchParams, page: 2, limit: 1 })
          .set('Authorization', 'Bearer ' + priyaToken)
        assert.equal(filteredExport.status, 200)
        assert.equal(filteredExport.headers['x-exported-count'], '2')
        assert.deepEqual(
          filteredExport.text.split('\r\n').slice(1).map((line) => line.split(',')[0]),
          filteredList.body.tasks.map((task) => task.taskKey),
        )

        const restrictedExport = await request(app)
          .get('/api/tasks/export/csv')
          .query({ project: SEED_PROJECT_IDS.RETL_ACTIVE })
          .set('Authorization', 'Bearer ' + priyaToken)
        assert.equal(restrictedExport.status, 200)
        assert.equal(restrictedExport.headers['x-exported-count'], '0')
        assert.equal(restrictedExport.text, expectedHeader)

        // 47. Empty CSV export returns 200 OK with header line only
        const emptyCsv = await request(app)
          .get('/api/tasks/export/csv?search=zero-matches-guaranteed-99999')
          .set('Authorization', `Bearer ${managerToken}`)
        assert.equal(emptyCsv.status, 200)
        assert.equal(emptyCsv.headers['x-exported-count'], '0')
        assert.equal(emptyCsv.text, expectedHeader)
      },
    )

    it('Phase 16C uses identical unavailable results for each bulk action and preserves partial success', async () => {
      assertConnectedToIsolatedTestDb()
      const missing = new mongoose.Types.ObjectId().toHexString()
      const restricted = SEED_TASK_IDS.RETL_1
      const auth = (req) => req.set('Authorization', `Bearer ${priyaToken}`)
      const created = await auth(request(app).post(`/api/projects/${SEED_PROJECT_IDS.FINX_ACTIVE}/tasks`))
        .send({ title: 'Phase 16C bulk fixture' }).expect(201)
      const authorized = created.body.task._id
      assert.notEqual(authorized.toUpperCase(), authorized)
      const oldEventCount = await TaskEvent.countDocuments({ task: restricted })
      for (const change of [
        { action: 'status', status: TASK_STATUSES.IN_PROGRESS },
        { action: 'assignees', mode: 'add', userIds: [SEED_USER_IDS.PRIYA_MEMBER] },
        { action: 'dueDate', dueDate: '2024-02-29T18:00:00Z' },
      ]) {
        const response = await auth(request(app).post('/api/tasks/bulk'))
          .send({ ...change, taskIds: [authorized, authorized.toUpperCase(), restricted, missing] }).expect(200)
        assert.deepEqual(response.body.summary, {
          action: change.action, totalRequested: 3, succeededCount: 1, failedCount: 2,
        })
        const [updated, hidden, absent] = response.body.results
        assert.equal(updated.success, true)
        assert.equal(updated.taskId, authorized)
        assert.equal(hidden.code, 'TASK_NOT_FOUND')
        assert.deepEqual({ ...hidden, taskId: missing }, absent)
      }
      const invalid = await auth(request(app).post('/api/tasks/bulk')).send({
        taskIds: [authorized], action: 'dueDate', dueDate: '2026-02-30T18:00:00+00:00',
      }).expect(400)
      assert.equal(invalid.body.error.code, 'INVALID_DUE_DATE')
      assert.equal(await TaskEvent.countDocuments({ task: restricted }), oldEventCount)
    })
  },
)
