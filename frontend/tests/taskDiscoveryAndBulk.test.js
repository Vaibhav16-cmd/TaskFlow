import assert from 'node:assert/strict'
import { after, beforeEach, describe, it } from 'node:test'
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
} from '../src/constants/taskConstants.js'
import { PROJECT_IDS, TASK_IDS, USER_IDS } from '../src/mocks/mockData.js'
import { mockStore } from '../src/mocks/mockStore.js'
import { projectService } from '../src/services/projectService.js'
import { taskService } from '../src/services/taskService.js'
import { escapeCsvCell } from '../src/utils/csvExport.js'
import { TASK_SORT_FIELDS } from '../src/utils/taskQueryEngine.js'

describe('Phase 6 Task Discovery, Filtering, Pagination, Bulk Operations & CSV Export Suite', () => {
  let manager
  let priyaMember
  let marcusMember
  let sofiaMember
  let kiranEmptyMember

  beforeEach(() => {
    const state = mockStore.resetToSeed()
    manager = state.users.find((u) => u._id === USER_IDS.AARAV_MANAGER)
    priyaMember = state.users.find((u) => u._id === USER_IDS.PRIYA_MEMBER)
    marcusMember = state.users.find((u) => u._id === USER_IDS.MARCUS_MEMBER)
    sofiaMember = state.users.find((u) => u._id === USER_IDS.SOFIA_MEMBER)
    kiranEmptyMember = state.users.find(
      (u) => u._id === USER_IDS.KIRAN_NEW_MEMBER,
    )
  })

  after(() => {
    mockStore.resetToSeed()
  })

  it('1. performs case-insensitive search across both task titles and descriptions', async () => {
    // Mixed-case title/description match ("fHiR" matches HLTH-1 and HLTH-4)
    const fhirRes = await taskService.queryTasks(
      { search: '  fHiR  ', limit: 25 },
      manager,
    )
    const fhirKeys = fhirRes.tasks.map((t) => t.taskKey).sort()
    assert.deepEqual(fhirKeys, ['HLTH-1', 'HLTH-4'])

    // Description-only keyword ("exponential backoff" only appears in RETL-2 description)
    const descOnlyRes = await taskService.queryTasks(
      { search: 'EXPONENTIAL BACKOFF', limit: 25 },
      manager,
    )
    assert.deepEqual(
      descOnlyRes.tasks.map((t) => t.taskKey),
      ['RETL-2'],
    )
  })

  it('2 & 3. applies individual and combined filters including unassigned and overdue calculations', async () => {
    // Project filter
    const finxOnly = await taskService.queryTasks(
      { project: PROJECT_IDS.FINX_ACTIVE, limit: 25 },
      manager,
    )
    assert.equal(finxOnly.pagination.totalItems, 6)
    assert.ok(finxOnly.tasks.every((t) => t.taskKey.startsWith('FINX-')))

    // Unassigned filter -> HLTH-4
    const unassignedOnly = await taskService.queryTasks(
      { assignee: 'unassigned', limit: 25 },
      manager,
    )
    assert.deepEqual(
      unassignedOnly.tasks.map((t) => t.taskKey),
      ['HLTH-4'],
    )

    // Overdue calculation:
    // Excludes Done tasks with past dueDate (FINX-1, HLTH-1) and tasks with null dueDate (HLTH-4, RETL-2).
    // Includes FINX-3 even though Priya dismissed her personal alert on FINX-3.
    const overdueRes = await taskService.queryTasks(
      { overdueOnly: true, limit: 25 },
      manager,
    )
    const overdueKeys = overdueRes.tasks.map((t) => t.taskKey).sort()
    assert.deepEqual(overdueKeys, ['FINX-2', 'FINX-3', 'HLTH-2', 'RETL-1'])

    // Combined filters: project FINX + assignee Priya + priority urgent + overdue
    const combinedRes = await taskService.queryTasks(
      {
        project: PROJECT_IDS.FINX_ACTIVE,
        assignee: priyaMember._id,
        priority: TASK_PRIORITIES.URGENT,
        overdueOnly: true,
        limit: 25,
      },
      manager,
    )
    assert.deepEqual(
      combinedRes.tasks.map((t) => t.taskKey),
      ['FINX-2'],
    )
  })

  it('4. sorts deterministically by dueDate (NULLS LAST), priority, and updatedAt', async () => {
    // dueDate ascending: earliest dates first, null dueDates (HLTH-4, RETL-2) strictly last
    const dueAsc = await taskService.queryTasks(
      {
        sortBy: TASK_SORT_FIELDS.DUE_DATE,
        sortOrder: 'asc',
        limit: 25,
      },
      manager,
    )
    const ascNullTail = dueAsc.tasks.slice(-2).map((t) => t.taskKey)
    assert.deepEqual(ascNullTail, ['HLTH-4', 'RETL-2'])
    for (let i = 0; i < dueAsc.tasks.length - 3; i += 1) {
      assert.ok(
        new Date(dueAsc.tasks[i].dueDate).getTime() <=
          new Date(dueAsc.tasks[i + 1].dueDate).getTime(),
      )
    }

    // dueDate descending: latest dates first, null dueDates STILL strictly last
    const dueDesc = await taskService.queryTasks(
      {
        sortBy: TASK_SORT_FIELDS.DUE_DATE,
        sortOrder: 'desc',
        limit: 25,
      },
      manager,
    )
    const descNullTail = dueDesc.tasks.slice(-2).map((t) => t.taskKey)
    assert.deepEqual(descNullTail, ['HLTH-4', 'RETL-2'])
    for (let i = 0; i < dueDesc.tasks.length - 3; i += 1) {
      assert.ok(
        new Date(dueDesc.tasks[i].dueDate).getTime() >=
          new Date(dueDesc.tasks[i + 1].dueDate).getTime(),
      )
    }

    // Priority descending: urgent (FINX-2, HLTH-2) -> high -> medium -> low
    const prioDesc = await taskService.queryTasks(
      {
        sortBy: TASK_SORT_FIELDS.PRIORITY,
        sortOrder: 'desc',
        limit: 25,
      },
      manager,
    )
    assert.deepEqual(
      prioDesc.tasks.slice(0, 2).map((t) => t.priority),
      ['urgent', 'urgent'],
    )
    assert.deepEqual(
      prioDesc.tasks.slice(-3).map((t) => t.priority),
      ['low', 'low', 'low'],
    )

    // Deterministic tie-breaking when two tasks share identical priority, dueDate, and updatedAt
    const sameIso = '2026-12-10T10:00:00.000Z'
    mockStore.transact((draft) => {
      const tA = draft.tasks.find((t) => t._id === TASK_IDS.FINX_2)
      const tB = draft.tasks.find((t) => t._id === TASK_IDS.HLTH_2)
      tA.updatedAt = sameIso
      tB.updatedAt = sameIso
      tA.dueDate = sameIso
      tB.dueDate = sameIso
    })

    const tieRun1 = await taskService.queryTasks(
      { sortBy: TASK_SORT_FIELDS.PRIORITY, sortOrder: 'desc', limit: 2 },
      manager,
    )
    const tieRun2 = await taskService.queryTasks(
      { sortBy: TASK_SORT_FIELDS.PRIORITY, sortOrder: 'desc', limit: 2 },
      manager,
    )
    assert.deepEqual(
      tieRun1.tasks.map((t) => t.taskKey),
      ['FINX-2', 'HLTH-2'],
    )
    assert.deepEqual(
      tieRun2.tasks.map((t) => t.taskKey),
      ['FINX-2', 'HLTH-2'],
    )
  })

  it('5, 6 & 7. enforces pagination metadata, role visibility scoping, and archived/soft-deleted exclusion', async () => {
    // Manager pagination across 13 active tasks (LEGC-1 and LEGC-2 excluded)
    const p1 = await taskService.queryTasks({ page: 1, limit: 5 }, manager)
    const p2 = await taskService.queryTasks({ page: 2, limit: 5 }, manager)
    const p3 = await taskService.queryTasks({ page: 3, limit: 5 }, manager)

    assert.equal(p1.pagination.totalItems, 13)
    assert.equal(p1.pagination.totalPages, 3)
    assert.equal(p1.pagination.hasPrevPage, false)
    assert.equal(p1.pagination.hasNextPage, true)
    assert.equal(p1.tasks.length, 5)
    assert.equal(p2.tasks.length, 5)
    assert.equal(p3.tasks.length, 3)
    assert.equal(p3.pagination.hasPrevPage, true)
    assert.equal(p3.pagination.hasNextPage, false)

    const unionKeys = [
      ...p1.tasks,
      ...p2.tasks,
      ...p3.tasks,
    ].map((t) => t.taskKey)
    assert.equal(new Set(unionKeys).size, 13)
    assert.ok(!unionKeys.some((k) => k.startsWith('LEGC-')))

    // Member Priya only sees FINX (6) + HLTH (4) = 10 tasks; RETL is completely hidden
    const priyaAll = await taskService.queryTasks({ limit: 25 }, priyaMember)
    assert.equal(priyaAll.pagination.totalItems, 10)
    assert.ok(!priyaAll.tasks.some((t) => t.taskKey.startsWith('RETL-')))

    // Even if Priya explicitly passes RETL's project ID in filter, 0 tasks leak
    const priyaForcedRetl = await taskService.queryTasks(
      { project: PROJECT_IDS.RETL_ACTIVE, limit: 25 },
      priyaMember,
    )
    assert.equal(priyaForcedRetl.pagination.totalItems, 0)
    assert.equal(priyaForcedRetl.tasks.length, 0)

    // Unassigned member Kiran sees 0 tasks
    const kiranRes = await taskService.queryTasks({ limit: 25 }, kiranEmptyMember)
    assert.equal(kiranRes.pagination.totalItems, 0)

    // Soft-deleting FINX-5 and archiving HLTH immediately excludes them from discovery
    await taskService.deleteTask(TASK_IDS.FINX_5, manager)
    await projectService.archiveProject(PROJECT_IDS.HLTH_ACTIVE, manager)

    const afterExclusions = await taskService.queryTasks({ limit: 25 }, manager)
    assert.equal(afterExclusions.pagination.totalItems, 8) // 13 - 1 (FINX-5) - 4 (HLTH)
    assert.ok(!afterExclusions.tasks.some((t) => t.taskKey === 'FINX-5'))
    assert.ok(!afterExclusions.tasks.some((t) => t.taskKey.startsWith('HLTH-')))
  })

  it('8 & 13. executes successful bulk status, unblocking, assignee (add/remove/replace), and due-date operations with immutable timeline events and alert dismissal resets', async () => {
    // A. Bulk status transition: Backlog -> In Progress on FINX-5 and HLTH-4
    const statusReport = await taskService.bulkUpdateTasks(
      {
        taskIds: [TASK_IDS.FINX_5, TASK_IDS.HLTH_4],
        action: 'status',
        status: TASK_STATUSES.IN_PROGRESS,
      },
      manager,
    )
    assert.equal(statusReport.summary.succeededCount, 2)
    assert.equal(statusReport.summary.failedCount, 0)

    // B. Bulk UNBLOCK restores exact blockedFromStatus across different prior states
    // FINX-3 is Blocked (from In Progress). Move FINX-4 (In Review) -> Blocked, then bulk UNBLOCK both!
    await taskService.transitionTaskStatus(
      TASK_IDS.FINX_4,
      TASK_STATUSES.BLOCKED,
      manager,
    )
    const unblockReport = await taskService.bulkUpdateTasks(
      {
        taskIds: [TASK_IDS.FINX_3, TASK_IDS.FINX_4],
        action: 'status',
        status: 'UNBLOCK',
      },
      manager,
    )
    assert.equal(unblockReport.summary.succeededCount, 2)
    assert.equal(
      (await taskService.getTaskById(TASK_IDS.FINX_3, manager)).status,
      TASK_STATUSES.IN_PROGRESS,
    )
    assert.equal(
      (await taskService.getTaskById(TASK_IDS.FINX_4, manager)).status,
      TASK_STATUSES.IN_REVIEW,
    )

    // C. Bulk assignees: Add Marcus to FINX-5, then Replace HLTH-4 assignees with Sofia, then Remove Marcus from FINX-2
    const addAssigneeReport = await taskService.bulkUpdateTasks(
      {
        taskIds: [TASK_IDS.FINX_5],
        action: 'assignees',
        mode: 'add',
        userIds: [marcusMember._id],
      },
      manager,
    )
    assert.equal(addAssigneeReport.summary.succeededCount, 1)
    const finx5AfterAdd = await taskService.getTaskById(TASK_IDS.FINX_5, manager)
    assert.deepEqual(finx5AfterAdd.assignees, [
      priyaMember._id,
      marcusMember._id,
    ])

    const removeAssigneeReport = await taskService.bulkUpdateTasks(
      {
        taskIds: [TASK_IDS.FINX_2],
        action: 'assignees',
        mode: 'remove',
        userIds: [marcusMember._id],
      },
      manager,
    )
    assert.equal(removeAssigneeReport.summary.succeededCount, 1)
    const finx2AfterRemove = await taskService.getTaskById(
      TASK_IDS.FINX_2,
      manager,
    )
    assert.deepEqual(finx2AfterRemove.assignees, [priyaMember._id]) // Preserved co-assignee Priya!

    const replaceAssigneeReport = await taskService.bulkUpdateTasks(
      {
        taskIds: [TASK_IDS.HLTH_4],
        action: 'assignees',
        mode: 'replace',
        userIds: [sofiaMember._id],
      },
      manager,
    )
    assert.equal(replaceAssigneeReport.summary.succeededCount, 1)

    // D. Bulk dueDate change clears personal alertDismissals on FINX-3 and appends immutable timeline event
    const finx3BeforeDue = await taskService.getTaskById(
      TASK_IDS.FINX_3,
      manager,
    )
    assert.equal(finx3BeforeDue.alertDismissals.length, 1)

    const dueReport = await taskService.bulkUpdateTasks(
      {
        taskIds: [TASK_IDS.FINX_3, TASK_IDS.HLTH_4],
        action: 'dueDate',
        dueDate: '2026-12-28',
      },
      manager,
    )
    assert.equal(dueReport.summary.succeededCount, 2)

    const finx3AfterDue = await taskService.getTaskById(
      TASK_IDS.FINX_3,
      manager,
    )
    assert.equal(finx3AfterDue.alertDismissals.length, 0)
    assert.equal(finx3AfterDue.dueDate, '2026-12-28T18:00:00.000Z')

    const finx3Events = await taskService.getTaskEvents(
      TASK_IDS.FINX_3,
      manager,
    )
    const latestDueEvent = finx3Events[finx3Events.length - 1]
    assert.equal(latestDueEvent.eventType, 'field_changed')
    assert.equal(latestDueEvent.field, 'dueDate')
    assert.equal(latestDueEvent.oldValue, finx3BeforeDue.dueDate)
    assert.equal(latestDueEvent.newValue, '2026-12-28T18:00:00.000Z')
    assert.equal(latestDueEvent.actor, manager._id)
  })

  it('9, 10, 11, 12 & 13. supports partial-success bulk updates, rejects illegal transitions, unfinished dependencies, and invalid project assignees independently, and never records misleading events for failures', async () => {
    // Move HLTH-3 (blocked by unfinished HLTH-2) into In Review so its ONLY barrier to Done is unfinished blocker HLTH-2
    await taskService.transitionTaskStatus(
      TASK_IDS.HLTH_3,
      TASK_STATUSES.IN_review || TASK_STATUSES.IN_REVIEW,
      manager,
    )

    const finx5EventsBefore = await taskService.getTaskEvents(
      TASK_IDS.FINX_5,
      manager,
    )
    const hlth3EventsBefore = await taskService.getTaskEvents(
      TASK_IDS.HLTH_3,
      manager,
    )
    const finx4EventsBefore = await taskService.getTaskEvents(
      TASK_IDS.FINX_4,
      manager,
    )

    // Batch status -> Done across:
    // 1. FINX-4 (In Review, blocker FINX-1 is Done) -> MUST SUCCEED
    // 2. HLTH-2 (In Review, blocker HLTH-1 is Done) -> MUST SUCCEED
    // 3. HLTH-3 (In Review, blocked by HLTH-2 which was unfinished pre-batch) -> MUST FAIL naming HLTH-2
    // 4. FINX-5 (Backlog -> Done illegal jump) -> MUST FAIL with illegal transition message
    // 5. LEGC-2 (Archived project task) -> MUST FAIL with archived read-only message
    const mixedStatusReport = await taskService.bulkUpdateTasks(
      {
        taskIds: [
          TASK_IDS.FINX_4,
          TASK_IDS.HLTH_2,
          TASK_IDS.HLTH_3,
          TASK_IDS.FINX_5,
          TASK_IDS.LEGC_2,
        ],
        action: 'status',
        status: TASK_STATUSES.DONE,
      },
      manager,
    )

    assert.equal(mixedStatusReport.summary.totalRequested, 5)
    assert.equal(mixedStatusReport.summary.succeededCount, 2)
    assert.equal(mixedStatusReport.summary.failedCount, 3)

    const byKey = new Map(
      mixedStatusReport.results.map((r) => [r.taskKey, r]),
    )
    assert.equal(byKey.get('FINX-4').success, true)
    assert.equal(byKey.get('HLTH-2').success, true)
    assert.equal(byKey.get('HLTH-3').success, false)
    assert.match(byKey.get('HLTH-3').reason, /HLTH-2/)
    assert.equal(byKey.get('FINX-5').success, false)
    assert.match(byKey.get('FINX-5').reason, /Illegal status transition/i)
    assert.equal(byKey.get('LEGC-2').success, false)
    assert.match(byKey.get('LEGC-2').reason, /archived/i)

    // Verify FINX-4 persisted Done + added 1 status event, while failed FINX-5 and HLTH-3 stayed untouched with ZERO new events
    assert.equal(
      (await taskService.getTaskById(TASK_IDS.FINX_4, manager)).status,
      TASK_STATUSES.DONE,
    )
    assert.equal(
      (await taskService.getTaskById(TASK_IDS.FINX_5, manager)).status,
      TASK_STATUSES.BACKLOG,
    )
    assert.equal(
      (await taskService.getTaskById(TASK_IDS.HLTH_3, manager)).status,
      TASK_STATUSES.IN_REVIEW,
    )
    assert.equal(
      (await taskService.getTaskEvents(TASK_IDS.FINX_4, manager)).length,
      finx4EventsBefore.length + 1,
    )
    assert.equal(
      (await taskService.getTaskEvents(TASK_IDS.FINX_5, manager)).length,
      finx5EventsBefore.length,
    )
    assert.equal(
      (await taskService.getTaskEvents(TASK_IDS.HLTH_3, manager)).length,
      hlth3EventsBefore.length,
    )

    // Cross-project bulk assignee partial success + unauthorized member project rejection:
    // Priya (member of FINX & HLTH, NOT RETL) attempts to add Sofia Chen across:
    // - HLTH-4 (Sofia IS a member of HLTH) -> SUCCEEDS
    // - FINX-5 (Sofia is NOT a member of FINX) -> FAILS naming Sofia Chen / FINX
    // - RETL-1 (Priya has NO permission on RETL) -> FAILS with permission error
    const mixedAssigneeReport = await taskService.bulkUpdateTasks(
      {
        taskIds: [TASK_IDS.HLTH_4, TASK_IDS.FINX_5, TASK_IDS.RETL_1],
        action: 'assignees',
        mode: 'add',
        userIds: [sofiaMember._id],
      },
      priyaMember,
    )

    assert.equal(mixedAssigneeReport.summary.succeededCount, 1)
    assert.equal(mixedAssigneeReport.summary.failedCount, 2)

    const assigneeByKey = new Map(
      mixedAssigneeReport.results.map((r) => [r.taskKey, r]),
    )
    assert.equal(assigneeByKey.get('HLTH-4').success, true)
    assert.equal(assigneeByKey.get('FINX-5').success, false)
    assert.match(assigneeByKey.get('FINX-5').reason, /Sofia Chen.*FINX/)
    assert.equal(assigneeByKey.get('RETL-1').success, false)
    assert.match(assigneeByKey.get('RETL-1').reason, /permission/i)
  })

  it('14. exports all filtered and sorted tasks across pages to CSV with RFC-4180 escaping and formula-injection neutralization', async () => {
    // Unit-check OWASP formula triggers on escapeCsvCell
    assert.equal(escapeCsvCell('=CMD()'), "'=CMD()")
    assert.equal(escapeCsvCell('+SUM(A1:A2)'), "'+SUM(A1:A2)")
    assert.equal(escapeCsvCell('-10+5'), "'-10+5")
    assert.equal(escapeCsvCell('@IMPORTXML()'), "'@IMPORTXML()")
    assert.equal(
      escapeCsvCell('  =HYPERLINK("http://evil")'),
      '"\'  =HYPERLINK(""http://evil"")"',
    )

    // Create a task containing commas, double quotes, multiline text, and a leading '=' formula payload
    const trickyTask = await taskService.createTask(
      {
        project: PROJECT_IDS.FINX_ACTIVE,
        title: '=2+5, "Quoted" Audit Task',
        description: 'Line 1, with comma\nLine 2 with "quotes"',
        priority: TASK_PRIORITIES.HIGH,
      },
      manager,
    )

    // Request CSV while pagination state is on page 1 with limit 3:
    // CSV MUST export ALL 14 active matching tasks for manager (not just the 3 on page 1)
    const managerExport = await taskService.exportTasksCsv(
      { page: 1, limit: 3 },
      manager,
    )
    assert.equal(managerExport.exportedCount, 14)
    assert.ok(managerExport.csvContent.includes('Task Key,Project Key,Project Name,Title,Description,Status,Priority,Assignees,Due Date,Overdue,Last Updated'))
    assert.ok(
      managerExport.csvContent.includes(
        `${trickyTask.taskKey},FINX,FinTech Client Portal Redesign,"'=2+5, ""Quoted"" Audit Task","Line 1, with comma\nLine 2 with ""quotes"""`,
      ),
    )
    assert.ok(!managerExport.csvContent.includes('LEGC-1'))

    // Member Priya exporting with status='In Progress' only gets her visible FINX/HLTH In Progress tasks (excludes RETL-1)
    const priyaFilteredExport = await taskService.exportTasksCsv(
      { status: TASK_STATUSES.IN_PROGRESS, page: 1, limit: 1 },
      priyaMember,
    )
    assert.equal(priyaFilteredExport.exportedCount, 2) // FINX-2 and HLTH-3
    assert.ok(priyaFilteredExport.csvContent.includes('FINX-2'))
    assert.ok(priyaFilteredExport.csvContent.includes('HLTH-3'))
    assert.ok(!priyaFilteredExport.csvContent.includes('RETL-1'))
  })
})
