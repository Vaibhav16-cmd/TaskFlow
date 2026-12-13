import {
  TASK_EVENT_TYPES,
  TASK_STATUSES,
  TASK_STATUS_LIST,
} from '../constants/domainConstants.js'
import { Task, TaskEvent, User } from '../models/index.js'
import { trailingUtcWeeks } from '../utils/reportDates.js'
import { activeTaskFilter, findActiveProjects } from '../utils/reportScope.js'

const STATUS_COLORS = {
  [TASK_STATUSES.BACKLOG]: '#64748B',
  [TASK_STATUSES.IN_PROGRESS]: '#4F46E5',
  [TASK_STATUSES.IN_REVIEW]: '#F59E0B',
  [TASK_STATUSES.BLOCKED]: '#DC2626',
  [TASK_STATUSES.DONE]: '#16A34A',
}

function aggregateTaskCounts(taskFilter, now, currentWeek) {
  return Task.aggregate([
    { $match: taskFilter },
    {
      $facet: {
        statuses: [
          {
            $group: {
              _id: '$status',
              count: { $sum: 1 },
              overdue: {
                $sum: {
                  $cond: [
                    { $and: [{ $eq: [{ $type: '$dueDate' }, 'date'] }, { $lt: ['$dueDate', now] }] },
                    1,
                    0,
                  ],
                },
              },
              dueThisWeek: {
                $sum: {
                  $cond: [
                    { $and: [{ $gte: ['$dueDate', currentWeek.start] }, { $lt: ['$dueDate', currentWeek.end] }] },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ],
        workload: [
          { $match: { status: { $ne: TASK_STATUSES.DONE } } },
          { $project: { assignees: { $setUnion: [{ $ifNull: ['$assignees', []] }, []] } } },
          { $unwind: { path: '$assignees', preserveNullAndEmptyArrays: true } },
          { $group: { _id: '$assignees', count: { $sum: 1 } } },
        ],
      },
    },
  ])
}

function aggregateCompletions(taskFilter, start, end) {
  return TaskEvent.aggregate([
    {
      $match: {
        eventType: TASK_EVENT_TYPES.FIELD_CHANGED,
        field: 'status',
        newValue: TASK_STATUSES.DONE,
        createdAt: { $gte: start, $lt: end },
      },
    },
    {
      $lookup: {
        from: Task.collection.name,
        localField: 'task',
        foreignField: '_id',
        pipeline: [{ $match: taskFilter }, { $project: { _id: 1 } }],
        as: 'visibleTask',
      },
    },
    { $match: { 'visibleTask.0': { $exists: true } } },
    {
      $group: {
        _id: { $dateTrunc: { date: '$createdAt', unit: 'week', timezone: 'UTC', startOfWeek: 'monday' } },
        count: { $sum: 1 },
      },
    },
  ])
}

export async function getDashboard(actor, now = new Date()) {
  const projects = await findActiveProjects(actor)
  const weeks = trailingUtcWeeks(now)
  const currentWeek = weeks.at(-1)
  const taskFilter = activeTaskFilter(projects)
  const memberIds = [...new Set(projects.flatMap(({ members }) => (members ?? []).map(String)))]
  const [[counts], completions, users] = projects.length
    ? await Promise.all([
        aggregateTaskCounts(taskFilter, now, currentWeek),
        aggregateCompletions(taskFilter, weeks[0].start, currentWeek.end),
        User.find({ _id: { $in: memberIds } }).select('name role avatarColor').lean(),
      ])
    : [[], [], []]

  const statuses = counts?.statuses ?? []
  const totalVisibleTasks = statuses.reduce((sum, row) => sum + row.count, 0)
  const kpis = { openTasks: 0, overdueTasks: 0, dueThisWeek: 0, completedThisWeek: 0 }
  for (const row of statuses) {
    if (row._id === TASK_STATUSES.DONE) continue
    kpis.openTasks += row.count
    kpis.overdueTasks += row.overdue
    kpis.dueThisWeek += row.dueThisWeek
  }

  const statusCounts = new Map(statuses.map(({ _id, count }) => [_id, count]))
  const statusBreakdown = TASK_STATUS_LIST.map((status) => {
    const count = statusCounts.get(status) ?? 0
    return {
      status,
      count,
      color: STATUS_COLORS[status],
      percentage: totalVisibleTasks ? Math.round(count * 100 / totalVisibleTasks) : 0,
    }
  })
  const workload = new Map((counts?.workload ?? []).map(({ _id, count }) => [_id ? String(_id) : null, count]))
  const assigneeWorkload = users.map((user) => ({
    assigneeId: String(user._id),
    name: user.name,
    role: user.role,
    avatarColor: user.avatarColor || '#4F46E5',
    openTasks: workload.get(String(user._id)) ?? 0,
    isUnassigned: false,
  })).sort((a, b) => b.openTasks - a.openTasks || a.name.localeCompare(b.name) ||
    a.assigneeId.localeCompare(b.assigneeId))
  const unassigned = workload.get(null) ?? 0
  if (unassigned > 0) {
    assigneeWorkload.push({
      assigneeId: 'unassigned',
      name: 'Unassigned',
      role: null,
      avatarColor: '#94A3B8',
      openTasks: unassigned,
      isUnassigned: true,
    })
  }

  const completedByWeek = new Map(completions.map(({ _id, count }) => [_id.getTime(), count]))
  const weeklyCompletions = weeks.map(({ start, end, ...week }) => ({
    ...week,
    completions: completedByWeek.get(start.getTime()) ?? 0,
  }))
  kpis.completedThisWeek = weeklyCompletions.at(-1).completions

  return {
    meta: {
      generatedAt: now.toISOString(),
      timezone: 'UTC',
      weekConvention: 'Monday 00:00:00.000Z – Sunday 23:59:59.999Z',
      currentWeekRange: currentWeek.weekRange,
      visibleProjectCount: projects.length,
      totalVisibleTasks,
      totalEightWeekCompletions: weeklyCompletions.reduce((sum, week) => sum + week.completions, 0),
    },
    kpis,
    statusBreakdown,
    assigneeWorkload,
    weeklyCompletions,
  }
}
