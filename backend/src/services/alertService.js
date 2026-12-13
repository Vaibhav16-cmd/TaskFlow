import mongoose from 'mongoose'
import { TASK_PRIORITY_LIST, TASK_STATUSES } from '../constants/domainConstants.js'
import { assertProjectAccess } from '../middleware/authMiddleware.js'
import { Project, Task, User } from '../models/index.js'
import AppError from '../utils/AppError.js'
import { formatOverdueDuration } from '../utils/reportDates.js'
import { activeTaskFilter, findActiveProjects } from '../utils/reportScope.js'

function currentDismissal(task, userId) {
  return task.alertDismissals?.find((entry) =>
    String(entry.user) === userId &&
    (entry.dueDateRevision ?? 0) === (task.dueDateRevision ?? 0),
  )
}

export async function getOverdueAlerts(actor, now = new Date()) {
  const projects = await findActiveProjects(actor)
  const projectMap = new Map(projects.map((project) => [
    String(project._id),
    { ...project, memberIds: new Set((project.members ?? []).map(String)) },
  ]))
  const tasks = projects.length
    ? await Task.find({
        ...activeTaskFilter(projects),
        status: { $ne: TASK_STATUSES.DONE },
        dueDate: { $type: 'date', $lt: now },
      }).select('project taskKey title status priority dueDate dueDateRevision assignees alertDismissals')
        .lean()
    : []

  const assigneesByTask = new Map(tasks.map((task) => [
    String(task._id),
    (task.assignees ?? []).map(String).filter((id) => projectMap.get(String(task.project)).memberIds.has(id)),
  ]))
  const userIds = [...new Set([...assigneesByTask.values()].flat())]
  const users = userIds.length
    ? await User.find({ _id: { $in: userIds } }).select('name avatarColor').lean()
    : []
  const userMap = new Map(users.map((user) => [String(user._id), {
    _id: String(user._id),
    name: user.name,
    avatarColor: user.avatarColor || '#4F46E5',
  }]))
  const actorId = String(actor._id)
  const alerts = tasks.map((task) => {
    const _id = String(task._id)
    const project = String(task.project)
    const { key, name } = projectMap.get(project)
    const assignees = assigneesByTask.get(_id)
    const isAssignedToCurrentUser = assignees.includes(actorId)
    const dismissal = isAssignedToCurrentUser ? currentDismissal(task, actorId) : undefined
    const overdueMs = now.getTime() - task.dueDate.getTime()
    return {
      _id,
      project,
      projectDetails: { _id: project, key, name },
      taskKey: task.taskKey,
      title: task.title,
      status: task.status,
      priority: task.priority,
      dueDate: task.dueDate.toISOString(),
      assignees,
      assigneeDetails: assignees.map((id) => userMap.get(id)).filter(Boolean),
      overdueMs,
      overdueDurationLabel: formatOverdueDuration(overdueMs),
      isAssignedToCurrentUser,
      isDismissedByCurrentUser: Boolean(dismissal),
      dismissedAt: dismissal?.dismissedAt.toISOString() ?? null,
      canDismiss: isAssignedToCurrentUser && !dismissal,
    }
  }).sort((a, b) =>
    a.dueDate.localeCompare(b.dueDate) ||
    TASK_PRIORITY_LIST.indexOf(b.priority) - TASK_PRIORITY_LIST.indexOf(a.priority) ||
    a.taskKey.localeCompare(b.taskKey, undefined, { numeric: true }) ||
    a._id.localeCompare(b._id),
  )
  const activeAlerts = alerts.filter((alert) => !alert.isDismissedByCurrentUser)
  const dismissedAlerts = alerts.filter((alert) => alert.isDismissedByCurrentUser)
  return {
    alerts,
    activeAlerts,
    dismissedAlerts,
    activeCount: activeAlerts.length,
    dismissedCount: dismissedAlerts.length,
    assignedActiveCount: activeAlerts.filter((alert) => alert.isAssignedToCurrentUser).length,
    totalOverdueCount: alerts.length,
  }
}

async function readDismissibleTask(taskId, actor, now) {
  const task = await Task.findById(taskId)
    .select('project taskKey status isDeleted dueDate dueDateRevision assignees alertDismissals')
    .lean()
  if (!task || task.isDeleted) {
    throw new AppError('Task not found or has been deleted.', 404, 'TASK_NOT_FOUND')
  }
  const project = await Project.findById(task.project).select('isArchived members').lean()
  assertProjectAccess(project, actor)
  if (project.isArchived) {
    throw new AppError('Archived project tasks do not have active alerts.', 400, 'ARCHIVED_PROJECT_READ_ONLY')
  }
  if (!(task.assignees ?? []).some((assignee) => String(assignee) === String(actor._id))) {
    throw new AppError('You can only dismiss overdue alerts for tasks assigned to you.', 403, 'FORBIDDEN')
  }
  if (task.status === TASK_STATUSES.DONE || !task.dueDate || !(task.dueDate < now)) {
    throw new AppError('Only unfinished tasks past their due date have overdue alerts.', 400, 'ALERT_NOT_OVERDUE')
  }
  return task
}

function dismissalResult(task, userId, dismissedAt) {
  return {
    taskId: String(task._id),
    taskKey: task.taskKey,
    userId,
    dismissedAt: dismissedAt.toISOString(),
  }
}

export async function dismissAlert(taskId, actor, now = new Date()) {
  const task = await readDismissibleTask(taskId, actor, now)
  const actorId = String(actor._id)
  const existing = currentDismissal(task, actorId)
  if (existing) return dismissalResult(task, actorId, existing.dismissedAt)

  const user = new mongoose.Types.ObjectId(actorId)
  const revision = task.dueDateRevision ?? 0
  const updated = await Task.findOneAndUpdate(
    {
      _id: task._id,
      assignees: user,
      isDeleted: false,
      status: { $ne: TASK_STATUSES.DONE },
      dueDate: task.dueDate,
      dueDateRevision: task.dueDateRevision ?? null,
      alertDismissals: {
        $not: { $elemMatch: { user, dueDateRevision: { $in: revision === 0 ? [0, null] : [revision] } } },
      },
    },
    [{
      $set: {
        alertDismissals: {
          $concatArrays: [
            {
              $filter: {
                input: { $ifNull: ['$alertDismissals', []] },
                as: 'entry',
                cond: { $ne: ['$$entry.user', user] },
              },
            },
            [{ user, dismissedAt: now, dueDateRevision: revision }],
          ],
        },
      },
    }],
    { updatePipeline: true, timestamps: false },
  ).select('_id').lean()
  if (updated) return dismissalResult(task, actorId, now)

  const latest = await readDismissibleTask(taskId, actor, now)
  const concurrent = currentDismissal(latest, actorId)
  if (concurrent && (latest.dueDateRevision ?? 0) === revision &&
      latest.dueDate.getTime() === task.dueDate.getTime()) {
    return dismissalResult(latest, actorId, concurrent.dismissedAt)
  }
  throw new AppError('The overdue alert changed. Refresh and try again.', 409, 'ALERT_CHANGED')
}
