import {
  TASK_STATUSES,
  TASK_STATUS_COLORS,
  TASK_STATUS_LIST,
} from '../constants/taskConstants.js'
import {
  buildTrailingUtcWeeks,
  getUtcWeekBounds,
  isIsoWithinBounds,
  isPastDue,
} from './dateUtils.js'

/**
 * Determines whether a task timeline event represents an actual transition into Done.
 * Repeated completions (e.g. Done -> reopened to In Progress -> completed to Done again)
 * each emit their own immutable completion event and are counted in historical throughput.
 */
export function isTaskCompletionEvent(event) {
  return (
    Boolean(event) &&
    event.eventType === 'field_changed' &&
    event.field === 'status' &&
    event.newValue === TASK_STATUSES.DONE
  )
}

/**
 * Pure dashboard aggregation engine producing a payload identical in shape to the
 * planned Day 2 `GET /api/dashboard` response.
 *
 * Expects pre-scoped `projects`, `tasks`, `users`, and `taskEvents` for the authenticated user.
 * Soft-deleted tasks are excluded from current-state counts (`totalVisibleTasks`, `openTasks`,
 * `overdueTasks`, `dueThisWeek`, `statusBreakdown`, `assigneeWorkload`), while `completionTaskIds`
 * preserves historical completion events recorded on active projects.
 */
export function computeDashboardAnalytics({
  projects = [],
  tasks = [],
  completionTaskIds = null,
  users = [],
  taskEvents = [],
  referenceDate = new Date(),
}) {
  const nowDate =
    referenceDate instanceof Date ? referenceDate : new Date(referenceDate)
  const nowMs = nowDate.getTime()
  const { weekStartMs, weekEndMs } = getUtcWeekBounds(nowDate)

  const activeTasks = tasks.filter((task) => !task.isDeleted)
  const historicalTaskIdSet = new Set(
    Array.isArray(completionTaskIds)
      ? completionTaskIds
      : activeTasks.map((task) => task._id),
  )

  const completionEvents = taskEvents.filter(
    (event) =>
      historicalTaskIdSet.has(event.task) && isTaskCompletionEvent(event),
  )

  // 1. Headline KPIs
  let openTasks = 0
  let overdueTasks = 0
  let dueThisWeek = 0

  const statusCounts = {
    [TASK_STATUSES.BACKLOG]: 0,
    [TASK_STATUSES.IN_PROGRESS]: 0,
    [TASK_STATUSES.IN_REVIEW]: 0,
    [TASK_STATUSES.BLOCKED]: 0,
    [TASK_STATUSES.DONE]: 0,
  }

  for (const task of activeTasks) {
    if (Object.hasOwn(statusCounts, task.status)) {
      statusCounts[task.status] += 1
    }

    const isOpen = task.status !== TASK_STATUSES.DONE
    if (isOpen) {
      openTasks += 1

      if (isPastDue(task.dueDate, nowMs)) {
        overdueTasks += 1
      }

      if (isIsoWithinBounds(task.dueDate, weekStartMs, weekEndMs)) {
        dueThisWeek += 1
      }
    }
  }

  const completedThisWeek = completionEvents.filter((event) =>
    isIsoWithinBounds(event.createdAt, weekStartMs, weekEndMs),
  ).length

  // 2. Status Breakdown Series
  const statusBreakdown = TASK_STATUS_LIST.map((status) => ({
    status,
    count: statusCounts[status] || 0,
    color: TASK_STATUS_COLORS[status],
    percentage:
      activeTasks.length > 0
        ? Math.round(((statusCounts[status] || 0) / activeTasks.length) * 100)
        : 0,
  }))

  // 3. Assignee Workload Breakdown (open tasks across visible active projects)
  const visibleMemberIds = new Set()
  for (const project of projects) {
    if (Array.isArray(project.members)) {
      for (const memberId of project.members) {
        visibleMemberIds.add(memberId)
      }
    }
  }

  const userMap = new Map(users.map((u) => [u._id, u]))
  const workloadByUserId = new Map()

  for (const memberId of visibleMemberIds) {
    const member = userMap.get(memberId)
    if (member) {
      workloadByUserId.set(memberId, {
        assigneeId: member._id,
        name: member.name,
        role: member.role,
        avatarColor: member.avatarColor || '#4F46E5',
        openTasks: 0,
        isUnassigned: false,
      })
    }
  }

  let unassignedOpenTasks = 0

  for (const task of activeTasks) {
    if (task.status === TASK_STATUSES.DONE) continue

    const assignees = Array.isArray(task.assignees) ? task.assignees : []
    if (assignees.length === 0) {
      unassignedOpenTasks += 1
      continue
    }

    const uniqueAssignees = [...new Set(assignees)]
    for (const userId of uniqueAssignees) {
      if (!workloadByUserId.has(userId)) {
        const user = userMap.get(userId)
        if (!user) continue
        workloadByUserId.set(userId, {
          assigneeId: user._id,
          name: user.name,
          role: user.role,
          avatarColor: user.avatarColor || '#4F46E5',
          openTasks: 0,
          isUnassigned: false,
        })
      }
      workloadByUserId.get(userId).openTasks += 1
    }
  }

  const assigneeWorkload = Array.from(workloadByUserId.values()).sort(
    (a, b) => b.openTasks - a.openTasks || a.name.localeCompare(b.name),
  )

  if (unassignedOpenTasks > 0) {
    assigneeWorkload.push({
      assigneeId: 'unassigned',
      name: 'Unassigned',
      role: null,
      avatarColor: '#94A3B8',
      openTasks: unassignedOpenTasks,
      isUnassigned: true,
    })
  }

  // 4. Eight-Week Completion Series (Monday-to-Sunday UTC, including zero-completion weeks)
  const trailingWeeks = buildTrailingUtcWeeks(nowDate, 8)
  const weeklyCompletions = trailingWeeks.map((week) => {
    const completions = completionEvents.filter((event) =>
      isIsoWithinBounds(event.createdAt, week.startMs, week.endMs),
    ).length

    return {
      weekKey: week.weekKey,
      weekLabel: week.label,
      weekRange: week.rangeLabel,
      completions,
      isCurrentWeek: week.isCurrentWeek,
    }
  })

  const totalEightWeekCompletions = weeklyCompletions.reduce(
    (sum, item) => sum + item.completions,
    0,
  )

  return {
    meta: {
      generatedAt: nowDate.toISOString(),
      timezone: 'UTC',
      weekConvention: 'Monday 00:00:00.000Z – Sunday 23:59:59.999Z',
      currentWeekRange:
        trailingWeeks[trailingWeeks.length - 1]?.rangeLabel || '',
      visibleProjectCount: projects.length,
      totalVisibleTasks: activeTasks.length,
      totalEightWeekCompletions,
    },
    kpis: {
      openTasks,
      overdueTasks,
      dueThisWeek,
      completedThisWeek,
    },
    statusBreakdown,
    assigneeWorkload,
    weeklyCompletions,
  }
}
