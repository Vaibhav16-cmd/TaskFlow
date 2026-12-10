import assert from 'node:assert/strict'
import { after, beforeEach, describe, it } from 'node:test'
import { TASK_STATUSES } from '../src/constants/taskConstants.js'
import { PROJECT_IDS, TASK_IDS, USER_IDS } from '../src/mocks/mockData.js'
import { mockStore } from '../src/mocks/mockStore.js'
import { alertService } from '../src/services/alertService.js'
import { projectService } from '../src/services/projectService.js'
import { taskService } from '../src/services/taskService.js'
import { formatOverdueDuration } from '../src/utils/dateUtils.js'

describe('Phase 7 Overdue Alerts, Dismissal Persistence, Authorization & Reappearance Suite', () => {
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

  it('1. identifies overdue unfinished tasks, formats overdue durations, and excludes completed, null/future-due, archived, soft-deleted, and inaccessible tasks', async () => {
    // Duration helper formatting checks across mins, hours, days+hours, and 7+ days
    const anchorMs = Date.parse('2026-12-11T12:00:00.000Z')
    assert.equal(
      formatOverdueDuration('2026-12-11T11:45:00.000Z', anchorMs),
      '15 mins overdue',
    )
    assert.equal(
      formatOverdueDuration('2026-12-11T07:00:00.000Z', anchorMs),
      '5 hours overdue',
    )
    assert.equal(
      formatOverdueDuration('2026-12-09T08:00:00.000Z', anchorMs),
      '2 days, 4 hrs overdue',
    )
    assert.equal(
      formatOverdueDuration('2026-12-01T12:00:00.000Z', anchorMs),
      '10 days overdue',
    )
    assert.equal(
      formatOverdueDuration('2026-12-12T12:00:00.000Z', anchorMs),
      '',
    )

    // Manager sees all 4 overdue unfinished tasks across active projects (FINX-2, FINX-3, HLTH-2, RETL-1)
    // Excludes Done tasks with past due dates (FINX-1, HLTH-1), null-due tasks (HLTH-4, RETL-2),
    // future tasks (FINX-5, HLTH-3), and archived project tasks (LEGC-1, LEGC-2).
    const mgrAlerts = await alertService.getOverdueAlerts(manager)
    assert.equal(mgrAlerts.totalOverdueCount, 4)
    assert.equal(mgrAlerts.activeCount, 4)
    assert.equal(mgrAlerts.dismissedCount, 0)
    assert.deepEqual(
      mgrAlerts.alerts.map((t) => t.taskKey).sort(),
      ['FINX-2', 'FINX-3', 'HLTH-2', 'RETL-1'],
    )
    for (const item of mgrAlerts.alerts) {
      assert.ok(item.overdueMs > 0)
      assert.match(item.overdueDurationLabel, /overdue$/)
      assert.ok(item.projectDetails?.key)
    }

    // Member Priya belongs to FINX and HLTH (not RETL):
    // Total visible overdue = 3 (FINX-2, FINX-3, HLTH-2); FINX-3 is already dismissed by Priya in seed data -> activeCount = 2
    const priyaAlerts = await alertService.getOverdueAlerts(priyaMember)
    assert.equal(priyaAlerts.totalOverdueCount, 3)
    assert.equal(priyaAlerts.activeCount, 2)
    assert.equal(priyaAlerts.dismissedCount, 1)
    assert.equal(priyaAlerts.assignedActiveCount, 2)
    assert.ok(!priyaAlerts.alerts.some((t) => t.taskKey.startsWith('RETL-')))
    assert.ok(!priyaAlerts.alerts.some((t) => t.taskKey.startsWith('LEGC-')))

    // Member Kiran belongs to 0 projects -> 0 alerts
    const kiranAlerts = await alertService.getOverdueAlerts(kiranEmptyMember)
    assert.equal(kiranAlerts.totalOverdueCount, 0)
    assert.equal(kiranAlerts.activeCount, 0)

    // Soft-deleting overdue RETL-1 immediately removes it from active overdue alerts
    await taskService.deleteTask(TASK_IDS.RETL_1, manager)
    const mgrAfterDelete = await alertService.getOverdueAlerts(manager)
    assert.equal(mgrAfterDelete.activeCount, 3)
    assert.ok(!mgrAfterDelete.alerts.some((t) => t.taskKey === 'RETL-1'))
  })

  it('2. persists individual assignee alert dismissals across simulated page refreshes without affecting co-assignees or immutable task history', async () => {
    const finx2EventsBefore = await taskService.getTaskEvents(
      TASK_IDS.FINX_2,
      manager,
    )
    const finx2TaskBefore = await taskService.getTaskById(
      TASK_IDS.FINX_2,
      manager,
    )

    // FINX-2 is co-assigned to Priya and Marcus. Priya dismisses her alert on FINX-2.
    const dismissal = await alertService.dismissAlert(
      TASK_IDS.FINX_2,
      priyaMember,
    )
    assert.equal(dismissal.taskKey, 'FINX-2')
    assert.equal(dismissal.userId, priyaMember._id)
    assert.ok(dismissal.dismissedAt)

    // Simulate full browser reload by serializing and restoring mockStore state
    const persistedRaw = mockStore.snapshot()
    mockStore.resetToSeed()
    mockStore.restoreSnapshot(persistedRaw)

    // After reload, Priya's FINX-2 alert remains dismissed (activeCount dropped 2 -> 1; dismissedCount rose 1 -> 2)
    const priyaAfterRefresh = await alertService.getOverdueAlerts(priyaMember)
    assert.equal(priyaAfterRefresh.activeCount, 1)
    assert.equal(priyaAfterRefresh.dismissedCount, 2)
    assert.deepEqual(
      priyaAfterRefresh.activeAlerts.map((t) => t.taskKey),
      ['HLTH-2'],
    )
    const priyaFinx2 = priyaAfterRefresh.alerts.find(
      (t) => t.taskKey === 'FINX-2',
    )
    assert.equal(priyaFinx2.isDismissedByCurrentUser, true)
    assert.equal(priyaFinx2.canDismiss, false)

    // Duplicate dismissal attempt by Priya is rejected with 409
    await assert.rejects(
      () => alertService.dismissAlert(TASK_IDS.FINX_2, priyaMember),
      (err) => err.status === 409 && /already dismissed/i.test(err.message),
    )

    // Co-assignee Marcus (member of FINX + RETL) is completely unaffected by Priya's dismissals!
    // Marcus sees 3 visible overdue tasks (FINX-2, FINX-3, RETL-1), all 3 active (FINX-2 and RETL-1 dismissible by Marcus; FINX-3 assigned only to Priya)
    const marcusAlerts = await alertService.getOverdueAlerts(marcusMember)
    assert.equal(marcusAlerts.activeCount, 3)
    assert.equal(marcusAlerts.dismissedCount, 0)
    assert.equal(marcusAlerts.assignedActiveCount, 2)
    const marcusFinx2 = marcusAlerts.alerts.find((t) => t.taskKey === 'FINX-2')
    assert.equal(marcusFinx2.isDismissedByCurrentUser, false)
    assert.equal(marcusFinx2.canDismiss, true)

    // Manager Aarav's portfolio overdue count is also unaffected
    const mgrAlerts = await alertService.getOverdueAlerts(manager)
    assert.equal(mgrAlerts.activeCount, 4)

    // Dismissing a personal alert must NOT mutate task status/dueDate or pollute immutable taskEvents
    const finx2EventsAfter = await taskService.getTaskEvents(
      TASK_IDS.FINX_2,
      manager,
    )
    const finx2TaskAfter = await taskService.getTaskById(
      TASK_IDS.FINX_2,
      manager,
    )
    assert.equal(finx2EventsAfter.length, finx2EventsBefore.length)
    assert.equal(finx2TaskAfter.status, finx2TaskBefore.status)
    assert.equal(finx2TaskAfter.dueDate, finx2TaskBefore.dueDate)
  })

  it('3. enforces strict authorization and state validation on alert dismissal', async () => {
    // Unauthenticated rejected (401)
    await assert.rejects(
      () => alertService.dismissAlert(TASK_IDS.FINX_2, null),
      (err) => err.status === 401,
    )

    // Manager Aarav is NOT assigned to FINX-2 -> rejected with 403 (even managers can only dismiss their own assigned tasks!)
    await assert.rejects(
      () => alertService.dismissAlert(TASK_IDS.FINX_2, manager),
      (err) =>
        err.status === 403 && /assigned to you/i.test(err.message),
    )

    // Member Marcus is in project FINX, so he can view FINX-3, but FINX-3 is assigned ONLY to Priya -> rejected with 403
    await assert.rejects(
      () => alertService.dismissAlert(TASK_IDS.FINX_3, marcusMember),
      (err) =>
        err.status === 403 && /assigned to you/i.test(err.message),
    )

    // Member Priya has no access to RETL -> rejected with 403
    await assert.rejects(
      () => alertService.dismissAlert(TASK_IDS.RETL_1, priyaMember),
      (err) => err.status === 403,
    )

    // Completed task FINX-1 (assigned to Priya, past due date, but Done) -> rejected with 400
    await assert.rejects(
      () => alertService.dismissAlert(TASK_IDS.FINX_1, priyaMember),
      (err) => err.status === 400 && /Completed tasks/i.test(err.message),
    )

    // Future due-date task FINX-5 (assigned to Priya, Backlog, due in +10 days) -> rejected with 400
    await assert.rejects(
      () => alertService.dismissAlert(TASK_IDS.FINX_5, priyaMember),
      (err) => err.status === 400 && /past their due date/i.test(err.message),
    )

    // Archived project task LEGC-2 -> rejected with 400
    await assert.rejects(
      () => alertService.dismissAlert(TASK_IDS.LEGC_2, priyaMember),
      (err) => err.status === 400 && /Archived project/i.test(err.message),
    )
  })

  it('4. makes dismissed alerts reappear whenever dueDate changes (including changing date and changing back, or via bulk due-date updates)', async () => {
    // Seed state: FINX-3 is dismissed by Priya (activeCount = 2)
    const finx3Original = await taskService.getTaskById(
      TASK_IDS.FINX_3,
      priyaMember,
    )
    const originalPastDueIso = finx3Original.dueDate
    const initialPriyaAlerts = await alertService.getOverdueAlerts(priyaMember)
    assert.equal(initialPriyaAlerts.activeCount, 2)

    // Move FINX-3 due date forward into the future, then move it BACK to the exact original past due date:
    // Approved Rule #5: old dismissal must NOT resurrect!
    await taskService.updateTask(
      TASK_IDS.FINX_3,
      { dueDate: '2027-02-15' },
      manager,
    )
    await taskService.updateTask(
      TASK_IDS.FINX_3,
      { dueDate: originalPastDueIso },
      manager,
    )

    const afterDateBounce = await alertService.getOverdueAlerts(priyaMember)
    assert.equal(afterDateBounce.activeCount, 3)
    assert.equal(afterDateBounce.dismissedCount, 0)
    const reopenedFinx3Alert = afterDateBounce.alerts.find(
      (t) => t.taskKey === 'FINX-3',
    )
    assert.equal(reopenedFinx3Alert.isDismissedByCurrentUser, false)
    assert.equal(reopenedFinx3Alert.canDismiss, true)

    // Dismiss HLTH-2 as Sofia, then change HLTH-2 due date to another past date via Phase 6 bulkUpdateTasks -> alert reappears for Sofia!
    await alertService.dismissAlert(TASK_IDS.HLTH_2, sofiaMember)
    assert.equal(
      (await alertService.getOverdueAlerts(sofiaMember)).dismissedCount,
      1,
    )

    await taskService.bulkUpdateTasks(
      {
        taskIds: [TASK_IDS.HLTH_2],
        action: 'dueDate',
        dueDate: '2026-11-20',
      },
      manager,
    )

    const sofiaAfterBulkDue = await alertService.getOverdueAlerts(sofiaMember)
    assert.equal(sofiaAfterBulkDue.dismissedCount, 0)
    const sofiaHlth2 = sofiaAfterBulkDue.alerts.find(
      (t) => t.taskKey === 'HLTH-2',
    )
    assert.equal(sofiaHlth2.isDismissedByCurrentUser, false)
    assert.equal(sofiaHlth2.canDismiss, true)
  })

  it('5. synchronizes alerts accurately across lifecycle completion/reopen, unassignment/re-assignment, membership removal, and project archive/restore', async () => {
    // A. Lifecycle: Moving overdue HLTH-2 (In Review -> Done) removes its alert; reopening (Done -> In Progress) brings it back
    await taskService.transitionTaskStatus(
      TASK_IDS.HLTH_2,
      TASK_STATUSES.DONE,
      priyaMember,
    )
    assert.equal(
      (await alertService.getOverdueAlerts(priyaMember)).activeCount,
      1, // Only FINX-2 remains active for Priya (FINX-3 is dismissed)
    )

    await taskService.transitionTaskStatus(
      TASK_IDS.HLTH_2,
      TASK_STATUSES.IN_PROGRESS,
      priyaMember,
    )
    assert.equal(
      (await alertService.getOverdueAlerts(priyaMember)).activeCount,
      2, // HLTH-2 is overdue again!
    )

    // B. Unassigning Priya from FINX-3 cleans up her old personal dismissal; re-assigning her yields a fresh active alert
    await taskService.unassignUser(TASK_IDS.FINX_3, priyaMember._id, manager)
    await taskService.assignUsers(TASK_IDS.FINX_3, [priyaMember._id], manager)
    const priyaAfterReassign = await alertService.getOverdueAlerts(priyaMember)
    const finx3AfterReassign = priyaAfterReassign.alerts.find(
      (t) => t.taskKey === 'FINX-3',
    )
    assert.equal(finx3AfterReassign.isDismissedByCurrentUser, false)
    assert.equal(finx3AfterReassign.canDismiss, true)
    assert.equal(priyaAfterReassign.activeCount, 3)

    // C. Archiving HLTH removes HLTH-2 from alerts; restoring HLTH restores HLTH-2 to alerts
    await projectService.archiveProject(PROJECT_IDS.HLTH_ACTIVE, manager)
    assert.equal(
      (await alertService.getOverdueAlerts(priyaMember)).activeCount,
      2, // FINX-2 and FINX-3
    )

    await projectService.restoreProject(PROJECT_IDS.HLTH_ACTIVE, manager)
    assert.equal(
      (await alertService.getOverdueAlerts(priyaMember)).activeCount,
      3, // FINX-2, FINX-3, and HLTH-2
    )

    // D. Removing Priya from project FINX revokes FINX visibility and cascades unassignment -> only HLTH-2 remains
    await projectService.removeProjectMember(
      PROJECT_IDS.FINX_ACTIVE,
      priyaMember._id,
      manager,
    )
    const priyaAfterRemoval = await alertService.getOverdueAlerts(priyaMember)
    assert.equal(priyaAfterRemoval.activeCount, 1)
    assert.deepEqual(
      priyaAfterRemoval.alerts.map((t) => t.taskKey),
      ['HLTH-2'],
    )
  })
})
