import apiClient from './apiClient.js'
import { APP_CONFIG } from '../constants/appConfig.js'
import {
  ROLES,
  TASK_PRIORITIES,
  TASK_STATUSES,
} from '../constants/taskConstants.js'
import { mockStore } from '../mocks/mockStore.js'
import { formatOverdueDuration, isPastDue } from '../utils/dateUtils.js'
import { taskService } from './taskService.js'

const delay = (ms = 70) => new Promise((resolve) => setTimeout(resolve, ms))

const PRIORITY_WEIGHT = {
  [TASK_PRIORITIES.LOW]: 1,
  [TASK_PRIORITIES.MEDIUM]: 2,
  [TASK_PRIORITIES.HIGH]: 3,
  [TASK_PRIORITIES.URGENT]: 4,
}

function createServiceError(message, status = 400) {
  const error = new Error(message)
  error.status = status
  return error
}

function resolveStoredActor(currentUser, users) {
  if (!currentUser || !currentUser._id) {
    throw createServiceError('Authentication is required.', 401)
  }
  const storedUser = users.find((u) => u._id === currentUser._id)
  if (!storedUser) {
    throw createServiceError('Authenticated user record not found.', 401)
  }
  return storedUser
}

function canUserAccessProject(project, actor) {
  if (!project || !actor) return false
  if (actor.role === ROLES.MANAGER) return true
  return Array.isArray(project.members) && project.members.includes(actor._id)
}

function compareOverdueAlerts(a, b) {
  // Most overdue (earliest due date) first
  const dueDiff =
    new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
  if (dueDiff !== 0) return dueDiff

  // Higher priority next
  const prioDiff =
    (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0)
  if (prioDiff !== 0) return prioDiff

  const keyDiff = String(a.taskKey || '').localeCompare(
    String(b.taskKey || ''),
    undefined,
    { numeric: true },
  )
  if (keyDiff !== 0) return keyDiff

  return String(a._id || '').localeCompare(String(b._id || ''))
}

/**
 * Overdue Alert Service (Phase 7).
 *
 * Future Express REST API contracts:
 * - `GET  /api/alerts/overdue`         -> `{ alerts, activeAlerts, dismissedAlerts, activeCount, dismissedCount, assignedActiveCount, totalOverdueCount }`
 * - `POST /api/alerts/:taskId/dismiss` -> `{ taskId, taskKey, userId, dismissedAt }`
 *
 * Approved Business Rules:
 * 1. Overdue alerts include tasks with a past `dueDate` (`dueDate < now`) whose status is not `Done`,
 *    excluding archived projects (`isArchived: true`) and soft-deleted tasks (`isDeleted: true`).
 * 2. Managers see overdue tasks across all active projects; Members see overdue tasks only in active
 *    projects they belong to.
 * 3. Only users currently assigned to an overdue task (`task.assignees.includes(actor._id)`) may
 *    dismiss its alert. Dismissals are strictly per-user and persisted in `task.alertDismissals`.
 * 4. Changing a task's `dueDate` clears `task.alertDismissals = []` (enforced in `taskService`),
 *    so previously dismissed alerts automatically reappear if the task remains or becomes overdue.
 *
 * Note: Mock-mode validation enforces RBAC and assignee-only dismissal rules in the browser for
 * frontend verification, but client-side logic is not a security boundary; authoritative server-side
 * enforcement will run on Express + MongoDB.
 */
export const alertService = {
  async getOverdueAlerts(currentUser, options = {}) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get('/alerts/overdue', { signal: options.signal })
      return response.data
    }

    if (!currentUser) {
      return {
        alerts: [],
        activeAlerts: [],
        dismissedAlerts: [],
        activeCount: 0,
        dismissedCount: 0,
        assignedActiveCount: 0,
        totalOverdueCount: 0,
      }
    }

    const state = mockStore.getState()
    const actor = resolveStoredActor(currentUser, state.users)
    const visibleActiveTasks = await taskService.getVisibleActiveTasks(actor)
    const nowMs =
      options?._nowMs !== undefined ? Number(options._nowMs) : Date.now()

    const overdueTasks = visibleActiveTasks
      .filter((task) => {
        if (task.isDeleted) return false
        if (task.status === TASK_STATUSES.DONE) return false
        return isPastDue(task.dueDate, nowMs)
      })
      .sort(compareOverdueAlerts)
      .map((task) => {
        const assignees = Array.isArray(task.assignees) ? task.assignees : []
        const isAssignedToCurrentUser = assignees.includes(actor._id)
        const dismissalRecord =
          isAssignedToCurrentUser && Array.isArray(task.alertDismissals)
            ? task.alertDismissals.find((entry) => entry.user === actor._id) ||
              null
            : null
        const isDismissedByCurrentUser = Boolean(dismissalRecord)
        const dueMs = new Date(task.dueDate).getTime()

        return {
          ...task,
          overdueMs: Math.max(0, nowMs - dueMs),
          overdueDurationLabel: formatOverdueDuration(task.dueDate, nowMs),
          isAssignedToCurrentUser,
          isDismissedByCurrentUser,
          dismissedAt: dismissalRecord?.dismissedAt || null,
          canDismiss: isAssignedToCurrentUser && !isDismissedByCurrentUser,
        }
      })

    const activeAlerts = overdueTasks.filter(
      (task) => !task.isDismissedByCurrentUser,
    )
    const dismissedAlerts = overdueTasks.filter(
      (task) => task.isDismissedByCurrentUser,
    )
    const assignedActiveCount = activeAlerts.filter(
      (task) => task.isAssignedToCurrentUser,
    ).length

    return {
      alerts: overdueTasks,
      activeAlerts,
      dismissedAlerts,
      activeCount: activeAlerts.length,
      dismissedCount: dismissedAlerts.length,
      assignedActiveCount,
      totalOverdueCount: overdueTasks.length,
    }
  },

  async dismissAlert(taskId, currentUser, options = {}) {
    const cleanTaskId = String(taskId || '').trim()

    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.post(`/alerts/${cleanTaskId}/dismiss`)
      return response.data
    }

    await delay()
    if (!currentUser || !currentUser._id) {
      throw createServiceError('Authentication is required.', 401)
    }
    if (!cleanTaskId) {
      throw createServiceError('Task ID is required to dismiss an alert.', 400)
    }

    const nowMs =
      options?._nowMs !== undefined ? Number(options._nowMs) : Date.now()
    const dismissedAt = new Date(nowMs).toISOString()

    return mockStore.transact((draft) => {
      const actor = resolveStoredActor(currentUser, draft.users)
      const task = draft.tasks.find((t) => t._id === cleanTaskId)

      if (!task || task.isDeleted) {
        throw createServiceError('Task not found or has been deleted.', 404)
      }

      const project = draft.projects.find((p) => p._id === task.project)
      if (!project) {
        throw createServiceError('Parent project not found.', 404)
      }

      if (!canUserAccessProject(project, actor)) {
        throw createServiceError(
          'You do not have permission to access alerts for this project.',
          403,
        )
      }

      if (project.isArchived) {
        throw createServiceError(
          'Archived project tasks do not generate active overdue alerts.',
          400,
        )
      }

      const assignees = Array.isArray(task.assignees) ? task.assignees : []
      if (!assignees.includes(actor._id)) {
        throw createServiceError(
          'You can only dismiss overdue alerts for tasks assigned to you.',
          403,
        )
      }

      if (task.status === TASK_STATUSES.DONE) {
        throw createServiceError(
          'Completed tasks do not have active overdue alerts.',
          400,
        )
      }

      if (!isPastDue(task.dueDate, nowMs)) {
        throw createServiceError(
          'Only unfinished tasks past their due date have overdue alerts.',
          400,
        )
      }

      if (!Array.isArray(task.alertDismissals)) {
        task.alertDismissals = []
      }

      const alreadyDismissed = task.alertDismissals.some(
        (entry) => entry.user === actor._id,
      )
      if (alreadyDismissed) {
        throw createServiceError(
          'You have already dismissed this overdue alert.',
          409,
        )
      }

      task.alertDismissals.push({
        user: actor._id,
        dismissedAt,
      })

      return {
        taskId: task._id,
        taskKey: task.taskKey,
        userId: actor._id,
        dismissedAt,
      }
    })
  },
}
