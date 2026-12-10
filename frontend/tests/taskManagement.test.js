import assert from 'node:assert/strict'
import { after, beforeEach, describe, it } from 'node:test'
import { TASK_PRIORITIES, TASK_STATUSES } from '../src/constants/taskConstants.js'
import { PROJECT_IDS, TASK_IDS, USER_IDS } from '../src/mocks/mockData.js'
import { mockStore } from '../src/mocks/mockStore.js'
import { alertService } from '../src/services/alertService.js'
import { dashboardService } from '../src/services/dashboardService.js'
import { projectService } from '../src/services/projectService.js'
import { taskService } from '../src/services/taskService.js'

describe('Phase 5 Task Management, Lifecycle, Dependencies & Immutable Timeline Suite', () => {
  let manager
  let elenaManager
  let priyaMember
  let marcusMember
  let sofiaMember

  beforeEach(() => {
    const state = mockStore.resetToSeed()
    manager = state.users.find((u) => u._id === USER_IDS.AARAV_MANAGER)
    elenaManager = state.users.find((u) => u._id === USER_IDS.ELENA_MANAGER)
    priyaMember = state.users.find((u) => u._id === USER_IDS.PRIYA_MEMBER)
    marcusMember = state.users.find((u) => u._id === USER_IDS.MARCUS_MEMBER)
    sofiaMember = state.users.find((u) => u._id === USER_IDS.SOFIA_MEMBER)
  })

  after(() => {
    mockStore.resetToSeed()
  })

  it('1, 2, 3, 4, 5 & 29. supports manager and member task creation in Backlog, never reuses deleted task keys, records creation/assignment/dependency events, and rejects unauthorized/invalid inputs', async () => {
    // 1. Manager creates FINX-7 with multiple assignees and multiple blockers
    const t7 = await taskService.createTask(
      {
        project: PROJECT_IDS.FINX_ACTIVE,
        title: '  Implement statement PDF watermark  ',
        description: '  Stamp account ID and export timestamp. ',
        priority: TASK_PRIORITIES.HIGH,
        dueDate: '2026-12-20',
        assignees: [priyaMember._id, marcusMember._id],
        blockedBy: [TASK_IDS.FINX_1, TASK_IDS.FINX_2],
      },
      manager,
    )

    assert.equal(t7.taskKey, 'FINX-7')
    assert.equal(t7.status, TASK_STATUSES.BACKLOG)
    assert.equal(t7.title, 'Implement statement PDF watermark')
    assert.equal(t7.assignees.length, 2)
    assert.equal(t7.blockedBy.length, 2)

    const t7Events = await taskService.getTaskEvents(t7._id, manager)
    assert.equal(t7Events[0].eventType, 'task_created')
    assert.equal(
      t7Events.filter((e) => e.eventType === 'assigned').length,
      2,
    )
    assert.equal(
      t7Events.filter((e) => e.eventType === 'dependency_added').length,
      2,
    )

    // 5. Delete FINX-7 and confirm next task created by Member Priya gets FINX-8 (never reuses FINX-7)
    await taskService.deleteTask(t7._id, manager)
    const t8 = await taskService.createTask(
      {
        project: PROJECT_IDS.FINX_ACTIVE,
        title: 'Add webhook dead-letter replay button',
        priority: TASK_PRIORITIES.MEDIUM,
      },
      priyaMember,
    )
    assert.equal(t8.taskKey, 'FINX-8')
    assert.equal(t8.status, TASK_STATUSES.BACKLOG)

    // 3. Unauthorized task creation (Priya is not a member of RETL)
    await assert.rejects(
      () =>
        taskService.createTask(
          {
            project: PROJECT_IDS.RETL_ACTIVE,
            title: 'Unauthorized RETL task',
          },
          priyaMember,
        ),
      (err) => err.status === 403,
    )

    // 4. Invalid fields rejected (whitespace title, bad priority, bad date, non-Backlog status)
    await assert.rejects(
      () =>
        taskService.createTask(
          { project: PROJECT_IDS.FINX_ACTIVE, title: '   ' },
          manager,
        ),
      /Task title is required/i,
    )
    await assert.rejects(
      () =>
        taskService.createTask(
          {
            project: PROJECT_IDS.FINX_ACTIVE,
            title: 'Bad Priority',
            priority: 'critical',
          },
          manager,
        ),
      /Priority must be/i,
    )
    await assert.rejects(
      () =>
        taskService.createTask(
          {
            project: PROJECT_IDS.FINX_ACTIVE,
            title: 'Bad Date',
            dueDate: 'not-a-date',
          },
          manager,
        ),
      /valid due date/i,
    )
    await assert.rejects(
      () =>
        taskService.createTask(
          {
            project: PROJECT_IDS.FINX_ACTIVE,
            title: 'Bypass Backlog',
            status: 'Done',
          },
          manager,
        ),
      /New tasks must start in Backlog/i,
    )
  })

  it('6, 7 & 30. edits task fields with old/new audit events, clears alert dismissals on dueDate change, suppresses no-op updates, and blocks status/project bypass', async () => {
    // FINX-3 has an existing alert dismissal by Priya
    const beforeTask = await taskService.getTaskById(TASK_IDS.FINX_3, manager)
    assert.equal(beforeTask.alertDismissals.length, 1)

    const updated = await taskService.updateTask(
      TASK_IDS.FINX_3,
      {
        title: 'Integrate KYC verification webhook v2',
        description: 'Updated callback payload handling.',
        priority: TASK_PRIORITIES.URGENT,
        dueDate: '2026-12-08',
      },
      priyaMember,
    )

    assert.equal(updated.title, 'Integrate KYC verification webhook v2')
    assert.equal(updated.priority, TASK_PRIORITIES.URGENT)
    assert.equal(
      updated.alertDismissals.length,
      0,
      'Changing dueDate clears personal alert dismissals',
    )

    const eventsAfterEdit = await taskService.getTaskEvents(
      TASK_IDS.FINX_3,
      manager,
    )
    const titleEvt = eventsAfterEdit.find(
      (e) => e.eventType === 'field_changed' && e.field === 'title',
    )
    const prioEvt = eventsAfterEdit.find(
      (e) => e.eventType === 'field_changed' && e.field === 'priority',
    )
    const dueEvt = eventsAfterEdit.find(
      (e) => e.eventType === 'field_changed' && e.field === 'dueDate',
    )
    assert.equal(
      titleEvt.oldValue,
      'Integrate third-party KYC verification webhook',
    )
    assert.equal(titleEvt.newValue, 'Integrate KYC verification webhook v2')
    assert.equal(prioEvt.oldValue, 'high')
    assert.equal(prioEvt.newValue, 'urgent')
    assert.ok(dueEvt.oldValue !== dueEvt.newValue)

    // 7. No-op update emits 0 new events and preserves updatedAt
    const countBeforeNoOp = eventsAfterEdit.length
    const updatedAtBeforeNoOp = updated.updatedAt
    const noOpResult = await taskService.updateTask(
      TASK_IDS.FINX_3,
      {
        title: '  Integrate KYC verification webhook v2  ',
        priority: TASK_PRIORITIES.URGENT,
      },
      priyaMember,
    )
    const eventsAfterNoOp = await taskService.getTaskEvents(
      TASK_IDS.FINX_3,
      manager,
    )
    assert.equal(eventsAfterNoOp.length, countBeforeNoOp)
    assert.equal(noOpResult.updatedAt, updatedAtBeforeNoOp)

    // Cannot change status or project via updateTask
    await assert.rejects(
      () =>
        taskService.updateTask(
          TASK_IDS.FINX_3,
          { status: TASK_STATUSES.DONE },
          manager,
        ),
      /Status cannot be changed through generic field updates/i,
    )
    await assert.rejects(
      () =>
        taskService.updateTask(
          TASK_IDS.FINX_3,
          { project: PROJECT_IDS.HLTH_ACTIVE },
          manager,
        ),
      /cannot be moved to another project/i,
    )
  })

  it('8, 9 & 10. enforces manager-only soft deletion, rejects deleting tasks with active dependents, excludes deleted tasks from active views/counts, and preserves audit & completion history', async () => {
    // 9. Member deletion rejected with 403 (even if caller passes a spoofed role property on the user object)
    await assert.rejects(
      () => taskService.deleteTask(TASK_IDS.FINX_5, priyaMember),
      (err) => err.status === 403,
    )
    await assert.rejects(
      () =>
        taskService.deleteTask(TASK_IDS.FINX_5, {
          ...priyaMember,
          role: 'manager',
        }),
      (err) => err.status === 403,
    )

    // Safe blocker policy: FINX-2 blocks FINX-3, so deleting FINX-2 is rejected with 409 naming FINX-3
    await assert.rejects(
      () => taskService.deleteTask(TASK_IDS.FINX_2, manager),
      (err) => err.status === 409 && /FINX-3/.test(err.message),
    )

    // Delete completed task FINX-6 (no dependents): verify excluded from active counts while preserving historical completion events
    const dashBefore = await dashboardService.getDashboardAnalytics(manager)
    assert.equal(dashBefore.meta.totalVisibleTasks, 13)
    assert.equal(dashBefore.kpis.completedThisWeek, 2)

    const deleted = await taskService.deleteTask(TASK_IDS.FINX_6, manager)
    assert.equal(deleted.isDeleted, true)

    // 10. Excluded from All Tasks, My Tasks, Project Tasks, and Project taskStats
    const allVisible = await taskService.getVisibleActiveTasks(manager)
    assert.equal(
      allVisible.some((t) => t._id === TASK_IDS.FINX_6),
      false,
    )
    const priyaMy = await taskService.getMyActiveTasks(priyaMember)
    assert.equal(
      priyaMy.some((t) => t._id === TASK_IDS.FINX_6),
      false,
    )
    const finxProject = await projectService.getProjectById(
      PROJECT_IDS.FINX_ACTIVE,
      manager,
    )
    assert.equal(finxProject.taskStats.totalTasks, 5)

    // Excluded from dependency selection
    await assert.rejects(
      () =>
        taskService.addTaskDependency(
          TASK_IDS.FINX_5,
          TASK_IDS.FINX_6,
          manager,
        ),
      /does not exist or has been deleted/i,
    )

    // Dashboard active task total drops 13 -> 12, while historical completion event count stays 2!
    const dashAfter = await dashboardService.getDashboardAnalytics(manager)
    assert.equal(dashAfter.meta.totalVisibleTasks, 12)
    assert.equal(dashAfter.kpis.completedThisWeek, 2)

    // Immutable audit trail preserved with task_deleted event appended
    const deletedTimeline = await taskService.getTaskEvents(
      TASK_IDS.FINX_6,
      manager,
    )
    assert.ok(deletedTimeline.some((e) => e.eventType === 'task_deleted'))
    assert.ok(
      deletedTimeline.some(
        (e) => e.eventType === 'field_changed' && e.newValue === 'Done',
      ),
    )
  })

  it('11–20 & 39–40. enforces strict lifecycle transitions, exact Blocked state restoration, blocker completion checks, reopen rules, and live Dashboard/Completion Chart updates', async () => {
    // 14. Illegal jumps from Backlog rejected (FINX-5 is in Backlog)
    for (const illegal of [
      TASK_STATUSES.IN_REVIEW,
      TASK_STATUSES.DONE,
      TASK_STATUSES.BLOCKED,
    ]) {
      await assert.rejects(
        () =>
          taskService.transitionTaskStatus(TASK_IDS.FINX_5, illegal, manager),
        /Illegal status transition/i,
      )
    }

    // 11. Backlog -> In Progress
    let t = await taskService.transitionTaskStatus(
      TASK_IDS.FINX_5,
      TASK_STATUSES.IN_PROGRESS,
      priyaMember,
    )
    assert.equal(t.status, TASK_STATUSES.IN_PROGRESS)

    // Illegal jump In Progress -> Done or In Progress -> Backlog rejected
    await assert.rejects(
      () =>
        taskService.transitionTaskStatus(
          TASK_IDS.FINX_5,
          TASK_STATUSES.DONE,
          priyaMember,
        ),
      /Illegal status transition/i,
    )
    await assert.rejects(
      () =>
        taskService.transitionTaskStatus(
          TASK_IDS.FINX_5,
          TASK_STATUSES.BACKLOG,
          priyaMember,
        ),
      /Illegal status transition/i,
    )

    // 15 & 17. In Progress -> Blocked -> restores In Progress
    t = await taskService.transitionTaskStatus(
      TASK_IDS.FINX_5,
      TASK_STATUSES.BLOCKED,
      priyaMember,
    )
    assert.equal(t.status, TASK_STATUSES.BLOCKED)
    assert.equal(t.blockedFromStatus, TASK_STATUSES.IN_PROGRESS)

    await assert.rejects(
      () =>
        taskService.transitionTaskStatus(
          TASK_IDS.FINX_5,
          TASK_STATUSES.IN_REVIEW,
          priyaMember,
        ),
      /Illegal status transition/i,
    )

    t = await taskService.transitionTaskStatus(
      TASK_IDS.FINX_5,
      TASK_STATUSES.IN_PROGRESS,
      priyaMember,
    )
    assert.equal(t.status, TASK_STATUSES.IN_PROGRESS)
    assert.equal(t.blockedFromStatus, null)

    // 12. In Progress -> In Review
    t = await taskService.transitionTaskStatus(
      TASK_IDS.FINX_5,
      TASK_STATUSES.IN_REVIEW,
      priyaMember,
    )
    assert.equal(t.status, TASK_STATUSES.IN_REVIEW)

    // Illegal backward step In Review -> In Progress rejected
    await assert.rejects(
      () =>
        taskService.transitionTaskStatus(
          TASK_IDS.FINX_5,
          TASK_STATUSES.IN_PROGRESS,
          priyaMember,
        ),
      /Illegal status transition/i,
    )

    // 16 & 17. In Review -> Blocked -> restores In Review
    t = await taskService.transitionTaskStatus(
      TASK_IDS.FINX_5,
      TASK_STATUSES.BLOCKED,
      priyaMember,
    )
    assert.equal(t.status, TASK_STATUSES.BLOCKED)
    assert.equal(t.blockedFromStatus, TASK_STATUSES.IN_REVIEW)

    t = await taskService.transitionTaskStatus(
      TASK_IDS.FINX_5,
      TASK_STATUSES.IN_REVIEW,
      priyaMember,
    )
    assert.equal(t.status, TASK_STATUSES.IN_REVIEW)
    assert.equal(t.blockedFromStatus, null)

    // 19. Link unfinished blocker FINX-2 to FINX-5 -> Done transition rejected naming FINX-2!
    await taskService.addTaskDependency(
      TASK_IDS.FINX_5,
      TASK_IDS.FINX_2,
      priyaMember,
    )
    await assert.rejects(
      () =>
        taskService.transitionTaskStatus(
          TASK_IDS.FINX_5,
          TASK_STATUSES.DONE,
          priyaMember,
        ),
      /FINX-2/,
    )

    // 20. Complete FINX-2 (In Progress -> In Review -> Done)
    await taskService.transitionTaskStatus(
      TASK_IDS.FINX_2,
      TASK_STATUSES.IN_REVIEW,
      priyaMember,
    )
    await taskService.transitionTaskStatus(
      TASK_IDS.FINX_2,
      TASK_STATUSES.DONE,
      priyaMember,
    )

    // Finishing FINX-2 does NOT auto-complete FINX-5
    const finx5StillReview = await taskService.getTaskById(
      TASK_IDS.FINX_5,
      priyaMember,
    )
    assert.equal(finx5StillReview.status, TASK_STATUSES.IN_REVIEW)

    // 13 & 40. Now FINX-5 can transition In Review -> Done, incrementing Completed This Week and 8-week chart!
    const dashBeforeDone =
      await dashboardService.getDashboardAnalytics(manager)
    const completedBefore = dashBeforeDone.kpis.completedThisWeek

    t = await taskService.transitionTaskStatus(
      TASK_IDS.FINX_5,
      TASK_STATUSES.DONE,
      priyaMember,
    )
    assert.equal(t.status, TASK_STATUSES.DONE)
    assert.ok(t.completedAt)

    const dashAfterDone = await dashboardService.getDashboardAnalytics(manager)
    assert.equal(dashAfterDone.kpis.completedThisWeek, completedBefore + 1)
    assert.equal(
      dashAfterDone.weeklyCompletions[7].completions,
      completedBefore + 1,
    )

    // 18. Reopen Done -> In Progress clears completedAt while preserving historical completion event!
    t = await taskService.transitionTaskStatus(
      TASK_IDS.FINX_5,
      TASK_STATUSES.IN_PROGRESS,
      priyaMember,
    )
    assert.equal(t.status, TASK_STATUSES.IN_PROGRESS)
    assert.equal(t.completedAt, null)

    const dashAfterReopen =
      await dashboardService.getDashboardAnalytics(manager)
    assert.equal(dashAfterReopen.kpis.completedThisWeek, completedBefore + 1)
  })

  it('21–24 & 31. validates multiple dependencies, rejects cross-project, self, duplicate, and direct reciprocal dependencies, and logs dependency events', async () => {
    // 22. Cross-project dependency rejected
    await assert.rejects(
      () =>
        taskService.addTaskDependency(
          TASK_IDS.FINX_5,
          TASK_IDS.HLTH_1,
          manager,
        ),
      /different project/i,
    )

    // 23. Self-dependency rejected
    await assert.rejects(
      () =>
        taskService.addTaskDependency(
          TASK_IDS.FINX_5,
          TASK_IDS.FINX_5,
          manager,
        ),
      /cannot depend on itself/i,
    )

    // 24. Direct reciprocal dependency rejected (FINX-3 already depends on FINX-2 -> FINX-2 cannot depend on FINX-3)
    await assert.rejects(
      () =>
        taskService.addTaskDependency(
          TASK_IDS.FINX_2,
          TASK_IDS.FINX_3,
          manager,
        ),
      /circular dependency/i,
    )

    // 21 & 24. Multiple dependencies & duplicate rejection
    await taskService.addTaskDependency(
      TASK_IDS.FINX_5,
      TASK_IDS.FINX_1,
      manager,
    )
    const afterSecond = await taskService.addTaskDependency(
      TASK_IDS.FINX_5,
      TASK_IDS.FINX_4,
      manager,
    )
    assert.equal(afterSecond.blockedBy.length, 2)

    await assert.rejects(
      () =>
        taskService.addTaskDependency(
          TASK_IDS.FINX_5,
          TASK_IDS.FINX_1,
          manager,
        ),
      (err) => err.status === 409,
    )

    await taskService.removeTaskDependency(
      TASK_IDS.FINX_5,
      TASK_IDS.FINX_4,
      manager,
    )

    // 31. Verify dependency_added and dependency_removed events exist
    const events = await taskService.getTaskEvents(TASK_IDS.FINX_5, manager)
    assert.ok(events.some((e) => e.eventType === 'dependency_added'))
    assert.ok(events.some((e) => e.eventType === 'dependency_removed'))
  })

  it('25, 26, 27, 31, 37 & 38. manages multiple assignees, rejects non-project members, preserves co-assignees on unassign, and updates My Tasks & All Tasks scoping', async () => {
    // 26. Non-project-member assignment rejected (Sofia is not in FINX)
    await assert.rejects(
      () =>
        taskService.assignUsers(TASK_IDS.FINX_5, [sofiaMember._id], manager),
      /not a member of project FINX/i,
    )

    // 25. Assign Marcus alongside existing assignee Priya on FINX-5
    const multiAssigned = await taskService.assignUsers(
      TASK_IDS.FINX_5,
      [marcusMember._id],
      manager,
    )
    assert.deepEqual(multiAssigned.assignees, [
      priyaMember._id,
      marcusMember._id,
    ])

    // Duplicate assignment rejected
    await assert.rejects(
      () =>
        taskService.assignUsers(TASK_IDS.FINX_5, [marcusMember._id], manager),
      (err) => err.status === 409,
    )

    // 27. Unassign Priya -> preserves Marcus
    const afterUnassign = await taskService.unassignUser(
      TASK_IDS.FINX_5,
      priyaMember._id,
      manager,
    )
    assert.deepEqual(afterUnassign.assignees, [marcusMember._id])

    // 37 & 38. Check My Tasks & All Tasks scoping
    const marcusMy = await taskService.getMyActiveTasks(marcusMember)
    assert.ok(marcusMy.some((t) => t._id === TASK_IDS.FINX_5))

    const priyaMy = await taskService.getMyActiveTasks(priyaMember)
    assert.equal(
      priyaMy.some((t) => t._id === TASK_IDS.FINX_5),
      false,
    )

    const priyaAll = await taskService.getVisibleActiveTasks(priyaMember)
    assert.equal(priyaAll.length, 10)
    assert.ok(priyaAll.every((t) => t.project !== PROJECT_IDS.RETL_ACTIVE))
  })

  it('32, 33, 34, 35 & 36. adds comments, rejects empty comments, enforces timeline immutability, blocks unauthorized direct task access, and locks archived-project tasks', async () => {
    // 33. Empty/whitespace comment rejected
    await assert.rejects(
      () => taskService.addTaskComment(TASK_IDS.FINX_2, '   \n  ', priyaMember),
      /Comment cannot be empty/i,
    )

    // 32. Valid comment appended chronologically
    const { event } = await taskService.addTaskComment(
      TASK_IDS.FINX_2,
      'Completed unit tests for PDF stream boundary checks.',
      priyaMember,
    )
    assert.equal(event.eventType, 'comment')
    assert.equal(
      event.commentBody,
      'Completed unit tests for PDF stream boundary checks.',
    )

    // 34. Timeline immutability: no edit/delete service APIs exist, and mutating returned events does not alter store
    assert.equal(taskService.updateComment, undefined)
    assert.equal(taskService.deleteComment, undefined)
    assert.equal(taskService.updateTaskEvent, undefined)
    assert.equal(taskService.deleteTaskEvent, undefined)

    const eventsCopy = await taskService.getTaskEvents(
      TASK_IDS.FINX_2,
      priyaMember,
    )
    const countBefore = eventsCopy.length
    eventsCopy.pop()
    const freshEvents = await taskService.getTaskEvents(
      TASK_IDS.FINX_2,
      priyaMember,
    )
    assert.equal(freshEvents.length, countBefore)

    // 35. Unauthorized direct task access (Priya accessing RETL-1) rejected with 403
    await assert.rejects(
      () => taskService.getTaskById(TASK_IDS.RETL_1, priyaMember),
      (err) => err.status === 403,
    )
    await assert.rejects(
      () => taskService.getTaskEvents(TASK_IDS.RETL_1, priyaMember),
      (err) => err.status === 403,
    )

    // 36. Archived project (LEGC) task mutations all rejected
    await assert.rejects(
      () =>
        taskService.createTask(
          { project: PROJECT_IDS.LEGC_ARCHIVED, title: 'Archived Create' },
          manager,
        ),
      /Archived projects are read-only/i,
    )
    await assert.rejects(
      () =>
        taskService.updateTask(
          TASK_IDS.LEGC_2,
          { title: 'Archived Edit' },
          manager,
        ),
      /Archived projects are read-only/i,
    )
    await assert.rejects(
      () =>
        taskService.transitionTaskStatus(
          TASK_IDS.LEGC_2,
          TASK_STATUSES.IN_REVIEW,
          manager,
        ),
      /Archived projects are read-only/i,
    )
    await assert.rejects(
      () => taskService.addTaskComment(TASK_IDS.LEGC_2, 'Blocked', manager),
      /Archived projects are read-only/i,
    )
    await assert.rejects(
      () => taskService.deleteTask(TASK_IDS.LEGC_2, elenaManager),
      /Archived projects are read-only/i,
    )
  })

  it('40b. updates alert counts automatically when due dates or status transitions cross overdue boundaries', async () => {
    const alertsBefore = await alertService.getOverdueAlerts(manager)
    assert.equal(alertsBefore.activeCount, 4)

    // Move overdue HLTH-2 (In Review, blocker HLTH-1 is Done) to Done -> active overdue alerts drop 4 -> 3!
    await taskService.transitionTaskStatus(
      TASK_IDS.HLTH_2,
      TASK_STATUSES.DONE,
      priyaMember,
    )
    const alertsAfterDone = await alertService.getOverdueAlerts(manager)
    assert.equal(alertsAfterDone.activeCount, 3)
  })
})
