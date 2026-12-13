import apiClient from './apiClient.js'
import { APP_CONFIG } from '../constants/appConfig.js'
import {
  ROLES,
  TASK_PRIORITIES,
  TASK_STATUSES,
} from '../constants/taskConstants.js'
import { generateMockObjectId, mockStore } from '../mocks/mockStore.js'
import {
  getTaskTransitionOptions,
  getUnfinishedBlockers,
  isValidTaskPriority,
  normalizeTaskDueDate,
  validateStatusTransition,
  validateTaskAssignees,
  validateTaskDependencies,
} from '../utils/taskLifecycle.js'
import { generateTasksCsv } from '../utils/csvExport.js'
import {
  filterAndSortTasks,
  paginateTasks,
} from '../utils/taskQueryEngine.js'

const delay = (ms = 90) => new Promise((resolve) => setTimeout(resolve, ms))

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

function assertAuthenticated(currentUser, users = null) {
  if (!currentUser || !currentUser._id) {
    throw createServiceError('Authentication is required.', 401)
  }
  if (Array.isArray(users)) {
    return resolveStoredActor(currentUser, users)
  }
  return currentUser
}

function assertManager(currentUser, users = null) {
  const actor = Array.isArray(users)
    ? resolveStoredActor(currentUser, users)
    : assertAuthenticated(currentUser)
  if (actor.role !== ROLES.MANAGER) {
    throw createServiceError(
      'Manager permissions are required for this operation.',
      403,
    )
  }
  return actor
}

function canUserAccessProject(project, user) {
  if (!project || !user) return false
  if (user.role === ROLES.MANAGER) return true
  return Array.isArray(project.members) && project.members.includes(user._id)
}

function assertProjectAccess(project, currentUser) {
  if (!project) {
    throw createServiceError('Project not found.', 404)
  }
  if (!canUserAccessProject(project, currentUser)) {
    throw createServiceError(
      'You do not have permission to access tasks in this project.',
      403,
    )
  }
}

function assertMutableTaskAndProject(task, project) {
  if (!task) {
    throw createServiceError('Task not found.', 404)
  }
  if (task.isDeleted) {
    throw createServiceError(
      'Deleted tasks are read-only and cannot be modified.',
      400,
    )
  }
  if (!project) {
    throw createServiceError('Parent project not found.', 404)
  }
  if (project.isArchived) {
    throw createServiceError(
      'Archived projects are read-only. Restore the project before modifying tasks.',
      400,
    )
  }
}

function extractTaskSequenceNumber(taskKey, projectKey) {
  const prefix = `${projectKey}-`
  if (typeof taskKey !== 'string' || !taskKey.startsWith(prefix)) return 0
  const num = Number.parseInt(taskKey.slice(prefix.length), 10)
  return Number.isFinite(num) && num > 0 ? num : 0
}

function enrichTask(task, project, users, allProjectTasks) {
  const userMap = new Map(users.map((u) => [u._id, u]))
  const activeProjectTaskMap = new Map(
    allProjectTasks.filter((t) => !t.isDeleted).map((t) => [t._id, t]),
  )

  const blockerTasks = (task.blockedBy || [])
    .map((blockerId) => activeProjectTaskMap.get(blockerId))
    .filter(Boolean)

  const blockerDetails = blockerTasks.map((b) => ({
    _id: b._id,
    taskKey: b.taskKey,
    title: b.title,
    status: b.status,
    isCompleted: b.status === TASK_STATUSES.DONE,
  }))

  const dependentDetails = allProjectTasks
    .filter(
      (other) =>
        !other.isDeleted &&
        other._id !== task._id &&
        Array.isArray(other.blockedBy) &&
        other.blockedBy.includes(task._id),
    )
    .map((d) => ({
      _id: d._id,
      taskKey: d.taskKey,
      title: d.title,
      status: d.status,
    }))

  const unfinishedBlockers = getUnfinishedBlockers(blockerTasks).map((b) => ({
    _id: b._id,
    taskKey: b.taskKey,
    title: b.title,
    status: b.status,
  }))

  const legalTransitions =
    project?.isArchived || task.isDeleted
      ? []
      : getTaskTransitionOptions(task, blockerTasks)

  return {
    ...task,
    isDeleted: Boolean(task.isDeleted),
    projectDetails: project || null,
    createdByDetails: userMap.get(task.createdBy) || null,
    deletedByDetails: task.deletedBy
      ? userMap.get(task.deletedBy) || null
      : null,
    assigneeDetails: (task.assignees || [])
      .map((id) => userMap.get(id))
      .filter(Boolean),
    blockerDetails,
    dependentDetails,
    unfinishedBlockers,
    legalTransitions,
  }
}

function enrichTimelineEvent(event, userMap, taskMap) {
  let targetUserDetails = null
  if (event.eventType === 'assigned' && event.newValue) {
    targetUserDetails = userMap.get(event.newValue) || null
  } else if (event.eventType === 'unassigned' && event.oldValue) {
    targetUserDetails = userMap.get(event.oldValue) || null
  }

  let targetTaskDetails = null
  if (event.eventType === 'dependency_added' && event.newValue) {
    const t = taskMap.get(event.newValue)
    targetTaskDetails = t ? { _id: t._id, taskKey: t.taskKey, title: t.title } : null
  } else if (event.eventType === 'dependency_removed' && event.oldValue) {
    const t = taskMap.get(event.oldValue)
    targetTaskDetails = t ? { _id: t._id, taskKey: t.taskKey, title: t.title } : null
  }

  return {
    ...event,
    actorDetails: userMap.get(event.actor) || null,
    targetUserDetails,
    targetTaskDetails,
  }
}

function getScopedEnrichedActiveTasks(state, actor) {
  const { projects, tasks, users } = state
  const visibleActiveProjectMap = new Map(
    projects
      .filter(
        (project) =>
          !project.isArchived && canUserAccessProject(project, actor),
      )
      .map((project) => [project._id, project]),
  )

  const tasksByProject = new Map()
  for (const t of tasks) {
    if (!tasksByProject.has(t.project)) {
      tasksByProject.set(t.project, [])
    }
    tasksByProject.get(t.project).push(t)
  }

  return tasks
    .filter(
      (task) => !task.isDeleted && visibleActiveProjectMap.has(task.project),
    )
    .map((task) =>
      enrichTask(
        task,
        visibleActiveProjectMap.get(task.project),
        users,
        tasksByProject.get(task.project) || [],
      ),
    )
}

/**
 * Task Management Service.
 *
 * Future Day 2 Express REST API contracts:
 * - `POST   /api/projects/:projectId/tasks`                -> `{ task: TaskDTO }`
 * - `GET    /api/projects/:projectId/tasks`                -> `{ tasks: TaskDTO[] }`
 * - `GET    /api/tasks`                                    -> `{ tasks: TaskDTO[], pagination?: PaginationDTO }`
 * - `GET    /api/tasks/export`                             -> `text/csv` (all filtered/sorted matches)
 * - `POST   /api/tasks/bulk`                               -> `{ summary: BulkSummaryDTO, results: BulkItemResultDTO[] }`
 * - `GET    /api/tasks/my`                                 -> `{ tasks: TaskDTO[] }`
 * - `GET    /api/tasks/:taskId`                            -> `{ task: TaskDTO }`
 * - `PATCH  /api/tasks/:taskId`                            -> `{ task: TaskDTO }`
 * - `DELETE /api/tasks/:taskId`                            -> `{ task: TaskDTO }` (manager only; soft-delete)
 * - `PATCH  /api/tasks/:taskId/status`                     -> `{ task: TaskDTO }`
 * - `POST   /api/tasks/:taskId/assignees`                  -> `{ task: TaskDTO }`
 * - `DELETE /api/tasks/:taskId/assignees/:userId`          -> `{ task: TaskDTO }`
 * - `POST   /api/tasks/:taskId/dependencies`               -> `{ task: TaskDTO }`
 * - `DELETE /api/tasks/:taskId/dependencies/:blockerId`    -> `{ task: TaskDTO }`
 * - `GET    /api/tasks/:taskId/activity`                   -> `{ events: TaskEventDTO[] }`
 * - `POST   /api/tasks/:taskId/comments`                   -> `{ event: TaskEventDTO, task: TaskDTO }`
 *
 * Note: Mock service assertions enforce RBAC, lifecycle, dependency, and immutability rules
 * for Day 1 evaluation, but client-side code is not a production security boundary.
 */
const TASK_FILTER_FIELDS = [
  'search', 'project', 'status', 'assignee', 'priority', 'overdue', 'overdueOnly',
  'sortBy', 'sortOrder',
]
const EDITABLE_TASK_FIELDS = ['title', 'description', 'priority', 'dueDate', 'assignees', 'blockedBy']

function pickFields(source, fields) {
  return Object.fromEntries(fields
    .filter((field) => Object.hasOwn(source, field))
    .map((field) => [field, source[field]]))
}

export const taskService = {
  getLegalTransitions(task, blockerTasks = null) {
    const resolvedBlockers =
      blockerTasks ||
      (task?.blockerDetails || []).map((b) => ({
        ...b,
        isDeleted: false,
      }))
    return getTaskTransitionOptions(task, resolvedBlockers)
  },

  async getVisibleActiveTasks(currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const tasks = []
      for (let page = 1; ; page += 1) {
        const result = await this.queryTasks({ page, limit: 100 }, currentUser)
        tasks.push(...result.tasks)
        if (!result.pagination.hasNextPage) return tasks
      }
    }

    await delay()
    if (!currentUser) return []

    const state = mockStore.getState()
    const actor = resolveStoredActor(currentUser, state.users)

    return getScopedEnrichedActiveTasks(state, actor).sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    )
  },

  /**
   * Shared Task Discovery Query Service (Phase 6).
   * Applies authorization + active-project + soft-delete scoping first,
   * then case-insensitive text search and multi-criteria filters,
   * deterministic sorting (`dueDate`, `priority`, `updatedAt`), and pagination.
   */
  async queryTasks(queryParams = {}, currentUser, { signal } = {}) {
    if (!APP_CONFIG.useMockApi) {
      const params = pickFields(queryParams, [...TASK_FILTER_FIELDS, 'page', 'limit'])
      const response = await apiClient.get('/tasks', { params, signal })
      return response.data
    }

    await delay(70)
    assertAuthenticated(currentUser)

    const state = mockStore.getState()
    const actor = assertAuthenticated(currentUser, state.users)
    const scopedTasks = getScopedEnrichedActiveTasks(state, actor)
    const nowMs =
      queryParams?._nowMs !== undefined
        ? Number(queryParams._nowMs)
        : Date.now()

    const sortedTasks = filterAndSortTasks(scopedTasks, queryParams, nowMs)
    return paginateTasks(sortedTasks, queryParams?.page, queryParams?.limit)
  },

  /**
   * Filtered & Sorted Full-Result CSV Export (Phase 6).
   * Exports ALL matching tasks across every page while enforcing identical
   * role, archive, and soft-delete visibility rules as `queryTasks`.
   */
  async exportTasksCsv(queryParams = {}, currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get('/tasks/export/csv', {
        params: pickFields(queryParams, TASK_FILTER_FIELDS),
        responseType: 'blob',
      })
      const disposition = response.headers.get('content-disposition') || ''
      const name = /(?:^|;)\s*filename=(?:"([^"]+)"|([^;]+))/i.exec(disposition)
      const filename = (name?.[1] || name?.[2])?.trim().split(/[\\/]/).at(-1)
      const count = response.headers.get('x-exported-count')
      return {
        csvContent: response.data,
        filename: filename || 'taskflow-tasks-' + new Date().toISOString().slice(0, 10) + '.csv',
        exportedCount: /^\d+$/.test(count ?? '') ? Number(count) : undefined,
      }
    }

    await delay(60)
    assertAuthenticated(currentUser)

    const state = mockStore.getState()
    const actor = assertAuthenticated(currentUser, state.users)
    const scopedTasks = getScopedEnrichedActiveTasks(state, actor)
    const nowMs =
      queryParams?._nowMs !== undefined
        ? Number(queryParams._nowMs)
        : Date.now()

    const matchedTasks = filterAndSortTasks(scopedTasks, queryParams, nowMs)
    const csvContent = generateTasksCsv(matchedTasks, nowMs)
    const dateStamp = new Date(nowMs).toISOString().slice(0, 10)

    return {
      csvContent,
      filename: `taskflow-tasks-${dateStamp}.csv`,
      exportedCount: matchedTasks.length,
    }
  },

  /**
   * Bulk Task Operations with Per-Task Independent Validation & Partial Success (Phase 6).
   * Supports:
   * - `action: 'status'`    (`status`: target status or `'UNBLOCK'`)
   * - `action: 'assignees'` (`mode`: `'add' | 'remove' | 'replace'`, `userIds`: string[])
   * - `action: 'dueDate'`   (`dueDate`: YYYY-MM-DD / ISO string, or `null` / `''` to clear)
   */
  async bulkUpdateTasks(payload, currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.post('/tasks/bulk', payload)
      return response.data
    }

    await delay(90)
    assertAuthenticated(currentUser)

    const rawIds = Array.isArray(payload?.taskIds) ? payload.taskIds : []
    const uniqueTaskIds = Array.from(
      new Set(rawIds.map((id) => String(id || '').trim()).filter(Boolean)),
    )
    if (uniqueTaskIds.length === 0) {
      throw createServiceError(
        'Select at least one task for a bulk operation.',
        400,
      )
    }

    const action = String(payload?.action || '').trim()
    if (!['status', 'assignees', 'dueDate'].includes(action)) {
      throw createServiceError(
        'Unsupported bulk operation. Expected status, assignees, or dueDate.',
        400,
      )
    }

    let rawTargetStatus = ''
    if (action === 'status') {
      rawTargetStatus = String(payload?.status || '').trim()
      if (!rawTargetStatus) {
        throw createServiceError(
          'Target status is required for bulk status update.',
          400,
        )
      }
    }

    let assigneeMode = 'add'
    let cleanUserIds = []
    if (action === 'assignees') {
      assigneeMode = String(payload?.mode || 'add').trim()
      if (!['add', 'remove', 'replace'].includes(assigneeMode)) {
        throw createServiceError(
          'Bulk assignee mode must be add, remove, or replace.',
          400,
        )
      }
      const rawUsers = Array.isArray(payload?.userIds) ? payload.userIds : []
      cleanUserIds = Array.from(
        new Set(rawUsers.map((id) => String(id || '').trim()).filter(Boolean)),
      )
      if (
        (assigneeMode === 'add' || assigneeMode === 'remove') &&
        cleanUserIds.length === 0
      ) {
        throw createServiceError(
          'Select at least one team member to add or remove.',
          400,
        )
      }
    }

    let dueResult = { valid: true, iso: null }
    if (action === 'dueDate') {
      dueResult = normalizeTaskDueDate(payload?.dueDate)
      if (!dueResult.valid) {
        throw createServiceError(dueResult.reason, 400)
      }
    }

    return mockStore.transact((draft) => {
      const actor = assertAuthenticated(currentUser, draft.users)
      const projectMap = new Map(draft.projects.map((p) => [p._id, p]))
      const userMap = new Map(draft.users.map((u) => [u._id, u]))
      // Snapshot pre-batch task states so blocker checks remain deterministic regardless of selection order
      const preBatchTaskMap = new Map(
        draft.tasks.map((t) => [t._id, { ...t }]),
      )
      const liveTaskMap = new Map(draft.tasks.map((t) => [t._id, t]))

      const nowIso = new Date().toISOString()
      const results = []

      for (const taskId of uniqueTaskIds) {
        const task = liveTaskMap.get(taskId)
        if (!task) {
          results.push({
            taskId,
            taskKey: taskId,
            title: 'Unknown task',
            success: false,
            message: null,
            reason: 'Task does not exist.',
          })
          continue
        }

        const project = projectMap.get(task.project)
        if (!project || !canUserAccessProject(project, actor)) {
          results.push({
            taskId,
            taskKey: task.taskKey,
            title: task.title,
            success: false,
            message: null,
            reason:
              'You do not have permission to modify tasks in this project.',
          })
          continue
        }

        if (task.isDeleted) {
          results.push({
            taskId,
            taskKey: task.taskKey,
            title: task.title,
            success: false,
            message: null,
            reason: 'Deleted tasks are read-only and cannot be modified.',
          })
          continue
        }

        if (project.isArchived) {
          results.push({
            taskId,
            taskKey: task.taskKey,
            title: task.title,
            success: false,
            message: null,
            reason: `Project ${project.key} is archived and read-only.`,
          })
          continue
        }

        if (action === 'status') {
          let resolvedTargetStatus = rawTargetStatus
          if (rawTargetStatus === 'UNBLOCK') {
            if (task.status !== TASK_STATUSES.BLOCKED) {
              results.push({
                taskId,
                taskKey: task.taskKey,
                title: task.title,
                success: false,
                message: null,
                reason: `Task ${task.taskKey} is currently "${task.status}"; only Blocked tasks can be unblocked.`,
              })
              continue
            }
            resolvedTargetStatus = task.blockedFromStatus || ''
          }

          const blockerTasks = (task.blockedBy || [])
            .map((id) => preBatchTaskMap.get(id))
            .filter((b) => b && !b.isDeleted)

          const check = validateStatusTransition(
            task,
            resolvedTargetStatus,
            blockerTasks,
            nowIso,
          )

          if (!check.valid) {
            results.push({
              taskId,
              taskKey: task.taskKey,
              title: task.title,
              success: false,
              message: null,
              reason: check.reason,
            })
            continue
          }

          const previousStatus = task.status
          task.status = check.nextFields.status
          task.blockedFromStatus = check.nextFields.blockedFromStatus
          task.completedAt = check.nextFields.completedAt
          task.updatedAt = nowIso
          project.updatedAt = nowIso

          draft.taskEvents.push({
            _id: generateMockObjectId(),
            task: task._id,
            actor: actor._id,
            eventType: 'field_changed',
            field: 'status',
            oldValue: previousStatus,
            newValue: task.status,
            commentBody: null,
            createdAt: nowIso,
          })

          results.push({
            taskId,
            taskKey: task.taskKey,
            title: task.title,
            success: true,
            message: `Status changed from ${previousStatus} to ${task.status}.`,
            reason: null,
          })
        } else if (action === 'assignees') {
          const currentAssignees = Array.isArray(task.assignees)
            ? task.assignees
            : []
          const currentSet = new Set(currentAssignees)

          if (assigneeMode === 'add') {
            const val = validateTaskAssignees({
              assigneeIds: cleanUserIds,
              project,
              allUsers: draft.users,
            })
            if (!val.valid) {
              results.push({
                taskId,
                taskKey: task.taskKey,
                title: task.title,
                success: false,
                message: null,
                reason: val.reason,
              })
              continue
            }

            const addedUsers = val.assigneeIds.filter(
              (uid) => !currentSet.has(uid),
            )
            if (addedUsers.length === 0) {
              results.push({
                taskId,
                taskKey: task.taskKey,
                title: task.title,
                success: false,
                message: null,
                reason:
                  'Selected team member(s) are already assigned to this task.',
              })
              continue
            }

            task.assignees = [...currentAssignees, ...addedUsers]
            task.updatedAt = nowIso
            project.updatedAt = nowIso

            for (const uid of addedUsers) {
              draft.taskEvents.push({
                _id: generateMockObjectId(),
                task: task._id,
                actor: actor._id,
                eventType: 'assigned',
                field: 'assignees',
                oldValue: null,
                newValue: uid,
                commentBody: null,
                createdAt: nowIso,
              })
            }

            const addedNames = addedUsers
              .map((uid) => userMap.get(uid)?.name || uid)
              .join(', ')
            results.push({
              taskId,
              taskKey: task.taskKey,
              title: task.title,
              success: true,
              message: `Assigned ${addedNames}.`,
              reason: null,
            })
          } else if (assigneeMode === 'remove') {
            const unknownUser = cleanUserIds.find((uid) => !userMap.has(uid))
            if (unknownUser) {
              results.push({
                taskId,
                taskKey: task.taskKey,
                title: task.title,
                success: false,
                message: null,
                reason: 'Selected assignee does not exist.',
              })
              continue
            }

            const removeSet = new Set(cleanUserIds)
            const removedUsers = currentAssignees.filter((uid) =>
              removeSet.has(uid),
            )
            if (removedUsers.length === 0) {
              results.push({
                taskId,
                taskKey: task.taskKey,
                title: task.title,
                success: false,
                message: null,
                reason:
                  'Selected team member(s) are not currently assigned to this task.',
              })
              continue
            }

            task.assignees = currentAssignees.filter(
              (uid) => !removeSet.has(uid),
            )
            if (Array.isArray(task.alertDismissals)) {
              task.alertDismissals = task.alertDismissals.filter(
                (entry) => !removeSet.has(entry.user),
              )
            }
            task.updatedAt = nowIso
            project.updatedAt = nowIso

            for (const uid of removedUsers) {
              draft.taskEvents.push({
                _id: generateMockObjectId(),
                task: task._id,
                actor: actor._id,
                eventType: 'unassigned',
                field: 'assignees',
                oldValue: uid,
                newValue: null,
                commentBody: null,
                createdAt: nowIso,
              })
            }

            const removedNames = removedUsers
              .map((uid) => userMap.get(uid)?.name || uid)
              .join(', ')
            results.push({
              taskId,
              taskKey: task.taskKey,
              title: task.title,
              success: true,
              message: `Unassigned ${removedNames}.`,
              reason: null,
            })
          } else {
            // replace mode
            const val = validateTaskAssignees({
              assigneeIds: cleanUserIds,
              project,
              allUsers: draft.users,
            })
            if (!val.valid) {
              results.push({
                taskId,
                taskKey: task.taskKey,
                title: task.title,
                success: false,
                message: null,
                reason: val.reason,
              })
              continue
            }

            const nextSet = new Set(val.assigneeIds)
            const addedUsers = val.assigneeIds.filter(
              (uid) => !currentSet.has(uid),
            )
            const removedUsers = currentAssignees.filter(
              (uid) => !nextSet.has(uid),
            )

            if (addedUsers.length === 0 && removedUsers.length === 0) {
              results.push({
                taskId,
                taskKey: task.taskKey,
                title: task.title,
                success: false,
                message: null,
                reason: 'Task already has the exact selected assignee set.',
              })
              continue
            }

            task.assignees = val.assigneeIds
            if (Array.isArray(task.alertDismissals)) {
              task.alertDismissals = task.alertDismissals.filter((entry) =>
                nextSet.has(entry.user),
              )
            }
            task.updatedAt = nowIso
            project.updatedAt = nowIso

            for (const uid of addedUsers) {
              draft.taskEvents.push({
                _id: generateMockObjectId(),
                task: task._id,
                actor: actor._id,
                eventType: 'assigned',
                field: 'assignees',
                oldValue: null,
                newValue: uid,
                commentBody: null,
                createdAt: nowIso,
              })
            }

            for (const uid of removedUsers) {
              draft.taskEvents.push({
                _id: generateMockObjectId(),
                task: task._id,
                actor: actor._id,
                eventType: 'unassigned',
                field: 'assignees',
                oldValue: uid,
                newValue: null,
                commentBody: null,
                createdAt: nowIso,
              })
            }

            const summaryLabel =
              val.assigneeIds.length === 0
                ? 'Cleared all assignees.'
                : `Replaced assignees with ${val.assigneeIds
                    .map((uid) => userMap.get(uid)?.name || uid)
                    .join(', ')}.`

            results.push({
              taskId,
              taskKey: task.taskKey,
              title: task.title,
              success: true,
              message: summaryLabel,
              reason: null,
            })
          }
        } else if (action === 'dueDate') {
          const nextDueIso = dueResult.iso
          const isSameDue =
            (task.dueDate === null && nextDueIso === null) ||
            (Boolean(task.dueDate) &&
              Boolean(nextDueIso) &&
              new Date(task.dueDate).getTime() ===
                new Date(nextDueIso).getTime())

          if (isSameDue) {
            results.push({
              taskId,
              taskKey: task.taskKey,
              title: task.title,
              success: false,
              message: null,
              reason: nextDueIso
                ? `Task already has due date ${nextDueIso.slice(0, 10)}.`
                : 'Task already has no due date.',
            })
            continue
          }

          const previousDue = task.dueDate
          task.dueDate = nextDueIso
          // Approved Rule #5: reset personal alert dismissals whenever dueDate actually changes
          task.alertDismissals = []
          task.updatedAt = nowIso
          project.updatedAt = nowIso

          draft.taskEvents.push({
            _id: generateMockObjectId(),
            task: task._id,
            actor: actor._id,
            eventType: 'field_changed',
            field: 'dueDate',
            oldValue: previousDue,
            newValue: nextDueIso,
            commentBody: null,
            createdAt: nowIso,
          })

          results.push({
            taskId,
            taskKey: task.taskKey,
            title: task.title,
            success: true,
            message: nextDueIso
              ? `Due date set to ${nextDueIso.slice(0, 10)}.`
              : 'Due date cleared.',
            reason: null,
          })
        }
      }

      const succeededCount = results.filter((r) => r.success).length
      const failedCount = results.length - succeededCount

      return {
        summary: {
          totalRequested: results.length,
          succeededCount,
          failedCount,
        },
        results,
      }
    })
  },

  async getMyActiveTasks(currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get('/tasks/my')
      return response.data.tasks
    }

    const visibleTasks = await this.getVisibleActiveTasks(currentUser)
    return visibleTasks.filter((task) =>
      (task.assignees || []).includes(currentUser?._id),
    )
  },

  async getProjectTasks(projectId, currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get(`/projects/${projectId}/tasks`)
      return response.data.tasks
    }

    await delay()
    assertAuthenticated(currentUser)

    const { projects, tasks, users } = mockStore.getState()
    const actor = assertAuthenticated(currentUser, users)
    const project = projects.find((p) => p._id === projectId)
    if (!project) {
      return []
    }

    assertProjectAccess(project, actor)

    const allProjectTasks = tasks.filter((t) => t.project === projectId)
    return allProjectTasks
      .filter((t) => !t.isDeleted)
      .map((task) => enrichTask(task, project, users, allProjectTasks))
  },

  async getTaskById(taskId, currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get(`/tasks/${taskId}`)
      return response.data.task
    }

    await delay()
    assertAuthenticated(currentUser)

    const { projects, tasks, users } = mockStore.getState()
    const actor = assertAuthenticated(currentUser, users)
    const task = tasks.find((t) => t._id === taskId)
    if (!task) return null

    const project = projects.find((p) => p._id === task.project)
    if (!project) return null

    assertProjectAccess(project, actor)

    const allProjectTasks = tasks.filter((t) => t.project === project._id)
    return enrichTask(task, project, users, allProjectTasks)
  },

  async createTask(payload, currentUser) {
    const projectId = String(
      payload?.project || payload?.projectId || '',
    ).trim()

    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.post(
        `/projects/${projectId}/tasks`,
        pickFields(payload, EDITABLE_TASK_FIELDS),
      )
      return response.data.task
    }

    await delay()
    assertAuthenticated(currentUser)

    if (!projectId) {
      throw createServiceError('Project is required.', 400)
    }

    if (
      payload?.status !== undefined &&
      payload.status !== TASK_STATUSES.BACKLOG
    ) {
      throw createServiceError('New tasks must start in Backlog.', 400)
    }

    const trimmedTitle = String(payload?.title || '').trim()
    if (!trimmedTitle) {
      throw createServiceError('Task title is required.', 400)
    }
    if (trimmedTitle.length < 2 || trimmedTitle.length > 160) {
      throw createServiceError(
        'Task title must be between 2 and 160 characters.',
        400,
      )
    }

    const trimmedDescription = String(payload?.description ?? '').trim()
    const priority =
      payload?.priority !== undefined ? payload.priority : TASK_PRIORITIES.MEDIUM

    if (!isValidTaskPriority(priority)) {
      throw createServiceError(
        'Priority must be low, medium, high, or urgent.',
        400,
      )
    }

    const dueDateResult = normalizeTaskDueDate(payload?.dueDate)
    if (!dueDateResult.valid) {
      throw createServiceError(dueDateResult.reason, 400)
    }

    const rawAssignees =
      payload?.assignees !== undefined ? payload.assignees : []
    const rawBlockedBy =
      payload?.blockedBy !== undefined ? payload.blockedBy : []

    return mockStore.transact((draft) => {
      const actor = assertAuthenticated(currentUser, draft.users)
      const project = draft.projects.find((p) => p._id === projectId)
      assertProjectAccess(project, actor)

      if (project.isArchived) {
        throw createServiceError(
          'Archived projects are read-only. Restore the project before creating tasks.',
          400,
        )
      }

      const assigneeValidation = validateTaskAssignees({
        assigneeIds: rawAssignees,
        project,
        allUsers: draft.users,
      })
      if (!assigneeValidation.valid) {
        throw createServiceError(assigneeValidation.reason, 400)
      }

      const dependencyValidation = validateTaskDependencies({
        taskId: null,
        taskKey: 'New task',
        projectId: project._id,
        projectKey: project.key,
        blockerIds: rawBlockedBy,
        allTasks: draft.tasks,
      })
      if (!dependencyValidation.valid) {
        throw createServiceError(dependencyValidation.reason, 400)
      }

      // Monotonic sequence guaranteed never to reuse deleted task keys
      const maxExistingSuffix = draft.tasks
        .filter((t) => t.project === project._id)
        .reduce(
          (max, t) =>
            Math.max(max, extractTaskSequenceNumber(t.taskKey, project.key)),
          0,
        )
      const nextSeq = Math.max(project.taskSeq || 0, maxExistingSuffix) + 1
      project.taskSeq = nextSeq

      const nowIso = new Date().toISOString()
      project.updatedAt = nowIso

      const newTask = {
        _id: generateMockObjectId(),
        project: project._id,
        taskKey: `${project.key}-${nextSeq}`,
        title: trimmedTitle,
        description: trimmedDescription,
        status: TASK_STATUSES.BACKLOG,
        blockedFromStatus: null,
        priority,
        dueDate: dueDateResult.iso,
        completedAt: null,
        assignees: assigneeValidation.assigneeIds,
        blockedBy: dependencyValidation.blockerIds,
        alertDismissals: [],
        isDeleted: false,
        deletedAt: null,
        deletedBy: null,
        createdBy: currentUser._id,
        createdAt: nowIso,
        updatedAt: nowIso,
      }

      draft.tasks.push(newTask)

      // 1. Immutable creation event
      draft.taskEvents.push({
        _id: generateMockObjectId(),
        task: newTask._id,
        actor: currentUser._id,
        eventType: 'task_created',
        field: null,
        oldValue: null,
        newValue: newTask.title,
        commentBody: null,
        metadata: { taskKey: newTask.taskKey },
        createdAt: nowIso,
      })

      // 2. Initial assignment events
      for (const uid of newTask.assignees) {
        draft.taskEvents.push({
          _id: generateMockObjectId(),
          task: newTask._id,
          actor: currentUser._id,
          eventType: 'assigned',
          field: 'assignees',
          oldValue: null,
          newValue: uid,
          commentBody: null,
          createdAt: nowIso,
        })
      }

      // 3. Initial blocking dependency events
      const taskMap = new Map(draft.tasks.map((t) => [t._id, t]))
      for (const blockerId of newTask.blockedBy) {
        const blockerTask = taskMap.get(blockerId)
        draft.taskEvents.push({
          _id: generateMockObjectId(),
          task: newTask._id,
          actor: currentUser._id,
          eventType: 'dependency_added',
          field: 'blockedBy',
          oldValue: null,
          newValue: blockerId,
          commentBody: null,
          metadata: { blockerTaskKey: blockerTask?.taskKey || null },
          createdAt: nowIso,
        })
      }

      const allProjectTasks = draft.tasks.filter(
        (t) => t.project === project._id,
      )
      return enrichTask(newTask, project, draft.users, allProjectTasks)
    })
  },

  async updateTask(taskId, payload, currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.patch(
        `/tasks/${taskId}`,
        pickFields(payload, EDITABLE_TASK_FIELDS),
      )
      return response.data.task
    }

    await delay()
    assertAuthenticated(currentUser)

    if (payload?.status !== undefined) {
      throw createServiceError(
        'Status cannot be changed through generic field updates. Use transitionTaskStatus instead.',
        400,
      )
    }

    return mockStore.transact((draft) => {
      const actor = assertAuthenticated(currentUser, draft.users)
      const task = draft.tasks.find((t) => t._id === taskId)
      if (!task) {
        throw createServiceError('Task not found.', 404)
      }

      const project = draft.projects.find((p) => p._id === task.project)
      assertProjectAccess(project, actor)
      assertMutableTaskAndProject(task, project)

      if (
        payload?.project !== undefined &&
        String(payload.project) !== task.project
      ) {
        throw createServiceError(
          'Tasks cannot be moved to another project.',
          400,
        )
      }

      if (
        payload?.taskKey !== undefined &&
        String(payload.taskKey) !== task.taskKey
      ) {
        throw createServiceError('Task key is immutable.', 400)
      }

      const nextTitle =
        payload?.title !== undefined ? String(payload.title).trim() : task.title
      if (!nextTitle) {
        throw createServiceError('Task title is required.', 400)
      }
      if (nextTitle.length < 2 || nextTitle.length > 160) {
        throw createServiceError(
          'Task title must be between 2 and 160 characters.',
          400,
        )
      }

      const nextDescription =
        payload?.description !== undefined
          ? String(payload.description).trim()
          : task.description

      const nextPriority =
        payload?.priority !== undefined ? payload.priority : task.priority
      if (!isValidTaskPriority(nextPriority)) {
        throw createServiceError(
          'Priority must be low, medium, high, or urgent.',
          400,
        )
      }

      let nextDueDate = task.dueDate
      if (payload?.dueDate !== undefined) {
        const dueResult = normalizeTaskDueDate(payload.dueDate)
        if (!dueResult.valid) {
          throw createServiceError(dueResult.reason, 400)
        }
        nextDueDate = dueResult.iso
      }

      let nextAssignees = task.assignees || []
      if (payload?.assignees !== undefined) {
        const assigneeVal = validateTaskAssignees({
          assigneeIds: payload.assignees,
          project,
          allUsers: draft.users,
        })
        if (!assigneeVal.valid) {
          throw createServiceError(assigneeVal.reason, 400)
        }
        nextAssignees = assigneeVal.assigneeIds
      }

      let nextBlockedBy = task.blockedBy || []
      if (payload?.blockedBy !== undefined) {
        const depVal = validateTaskDependencies({
          taskId: task._id,
          taskKey: task.taskKey,
          projectId: project._id,
          projectKey: project.key,
          blockerIds: payload.blockedBy,
          allTasks: draft.tasks,
        })
        if (!depVal.valid) {
          throw createServiceError(depVal.reason, 400)
        }
        nextBlockedBy = depVal.blockerIds
      }

      const nowIso = new Date().toISOString()
      const pendingEvents = []

      if (nextTitle !== task.title) {
        pendingEvents.push({
          _id: generateMockObjectId(),
          task: task._id,
          actor: currentUser._id,
          eventType: 'field_changed',
          field: 'title',
          oldValue: task.title,
          newValue: nextTitle,
          commentBody: null,
          createdAt: nowIso,
        })
        task.title = nextTitle
      }

      if (nextDescription !== task.description) {
        pendingEvents.push({
          _id: generateMockObjectId(),
          task: task._id,
          actor: currentUser._id,
          eventType: 'field_changed',
          field: 'description',
          oldValue: task.description,
          newValue: nextDescription,
          commentBody: null,
          createdAt: nowIso,
        })
        task.description = nextDescription
      }

      if (nextPriority !== task.priority) {
        pendingEvents.push({
          _id: generateMockObjectId(),
          task: task._id,
          actor: currentUser._id,
          eventType: 'field_changed',
          field: 'priority',
          oldValue: task.priority,
          newValue: nextPriority,
          commentBody: null,
          createdAt: nowIso,
        })
        task.priority = nextPriority
      }

      if (nextDueDate !== task.dueDate) {
        pendingEvents.push({
          _id: generateMockObjectId(),
          task: task._id,
          actor: currentUser._id,
          eventType: 'field_changed',
          field: 'dueDate',
          oldValue: task.dueDate,
          newValue: nextDueDate,
          commentBody: null,
          createdAt: nowIso,
        })
        task.dueDate = nextDueDate
        // Approved Rule #5: clear all personal alert dismissals whenever dueDate actually changes
        task.alertDismissals = []
      }

      if (payload?.assignees !== undefined) {
        const prevSet = new Set(task.assignees || [])
        const nextSet = new Set(nextAssignees)

        for (const uid of nextAssignees) {
          if (!prevSet.has(uid)) {
            pendingEvents.push({
              _id: generateMockObjectId(),
              task: task._id,
              actor: currentUser._id,
              eventType: 'assigned',
              field: 'assignees',
              oldValue: null,
              newValue: uid,
              commentBody: null,
              createdAt: nowIso,
            })
          }
        }

        for (const uid of task.assignees || []) {
          if (!nextSet.has(uid)) {
            pendingEvents.push({
              _id: generateMockObjectId(),
              task: task._id,
              actor: currentUser._id,
              eventType: 'unassigned',
              field: 'assignees',
              oldValue: uid,
              newValue: null,
              commentBody: null,
              createdAt: nowIso,
            })
          }
        }

        if (
          prevSet.size !== nextSet.size ||
          [...prevSet].some((id) => !nextSet.has(id))
        ) {
          task.assignees = nextAssignees
          if (Array.isArray(task.alertDismissals)) {
            task.alertDismissals = task.alertDismissals.filter((entry) =>
              nextSet.has(entry.user),
            )
          }
        }
      }

      if (payload?.blockedBy !== undefined) {
        const prevDeps = new Set(task.blockedBy || [])
        const nextDeps = new Set(nextBlockedBy)
        const taskMap = new Map(draft.tasks.map((t) => [t._id, t]))

        for (const blockerId of nextBlockedBy) {
          if (!prevDeps.has(blockerId)) {
            pendingEvents.push({
              _id: generateMockObjectId(),
              task: task._id,
              actor: currentUser._id,
              eventType: 'dependency_added',
              field: 'blockedBy',
              oldValue: null,
              newValue: blockerId,
              commentBody: null,
              metadata: {
                blockerTaskKey: taskMap.get(blockerId)?.taskKey || null,
              },
              createdAt: nowIso,
            })
          }
        }

        for (const blockerId of task.blockedBy || []) {
          if (!nextDeps.has(blockerId)) {
            pendingEvents.push({
              _id: generateMockObjectId(),
              task: task._id,
              actor: currentUser._id,
              eventType: 'dependency_removed',
              field: 'blockedBy',
              oldValue: blockerId,
              newValue: null,
              commentBody: null,
              metadata: {
                blockerTaskKey: taskMap.get(blockerId)?.taskKey || null,
              },
              createdAt: nowIso,
            })
          }
        }

        if (
          prevDeps.size !== nextDeps.size ||
          [...prevDeps].some((id) => !nextDeps.has(id))
        ) {
          task.blockedBy = nextBlockedBy
        }
      }

      // Only bump updatedAt and append events when at least one meaningful change occurred
      if (pendingEvents.length > 0) {
        task.updatedAt = nowIso
        project.updatedAt = nowIso
        draft.taskEvents.push(...pendingEvents)
      }

      const allProjectTasks = draft.tasks.filter(
        (t) => t.project === project._id,
      )
      return enrichTask(task, project, draft.users, allProjectTasks)
    })
  },

  async transitionTaskStatus(taskId, nextStatus, currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.patch(`/tasks/${taskId}/status`, {
        status: nextStatus,
      })
      return response.data.task
    }

    await delay()
    assertAuthenticated(currentUser)

    return mockStore.transact((draft) => {
      const actor = assertAuthenticated(currentUser, draft.users)
      const task = draft.tasks.find((t) => t._id === taskId)
      if (!task) {
        throw createServiceError('Task not found.', 404)
      }

      const project = draft.projects.find((p) => p._id === task.project)
      assertProjectAccess(project, actor)
      assertMutableTaskAndProject(task, project)

      const taskMap = new Map(draft.tasks.map((t) => [t._id, t]))
      const blockerTasks = (task.blockedBy || [])
        .map((id) => taskMap.get(id))
        .filter((b) => b && !b.isDeleted)

      const nowIso = new Date().toISOString()
      const check = validateStatusTransition(
        task,
        nextStatus,
        blockerTasks,
        nowIso,
      )

      if (!check.valid) {
        throw createServiceError(check.reason, 400)
      }

      const previousStatus = task.status
      task.status = check.nextFields.status
      task.blockedFromStatus = check.nextFields.blockedFromStatus
      task.completedAt = check.nextFields.completedAt
      task.updatedAt = nowIso
      project.updatedAt = nowIso

      draft.taskEvents.push({
        _id: generateMockObjectId(),
        task: task._id,
        actor: currentUser._id,
        eventType: 'field_changed',
        field: 'status',
        oldValue: previousStatus,
        newValue: task.status,
        commentBody: null,
        createdAt: nowIso,
      })

      const allProjectTasks = draft.tasks.filter(
        (t) => t.project === project._id,
      )
      return enrichTask(task, project, draft.users, allProjectTasks)
    })
  },

  async assignUsers(taskId, userIdsToAdd, currentUser) {
    const additions = Array.isArray(userIdsToAdd)
      ? userIdsToAdd
      : [userIdsToAdd]

    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.post(`/tasks/${taskId}/assignees`, {
        userIds: additions,
      })
      return response.data.task
    }

    await delay()
    assertAuthenticated(currentUser)

    if (additions.length === 0) {
      throw createServiceError('Provide at least one user to assign.', 400)
    }

    return mockStore.transact((draft) => {
      const actor = assertAuthenticated(currentUser, draft.users)
      const task = draft.tasks.find((t) => t._id === taskId)
      if (!task) throw createServiceError('Task not found.', 404)

      const project = draft.projects.find((p) => p._id === task.project)
      assertProjectAccess(project, actor)
      assertMutableTaskAndProject(task, project)

      const cleanAdditions = additions.map((id) => String(id || '').trim())
      const uniqueNew = new Set(cleanAdditions)
      if (uniqueNew.size !== cleanAdditions.length) {
        throw createServiceError(
          'Duplicate user IDs in assignment request.',
          400,
        )
      }

      const existingSet = new Set(task.assignees || [])
      for (const uid of cleanAdditions) {
        if (existingSet.has(uid)) {
          throw createServiceError(
            'User is already assigned to this task.',
            409,
          )
        }
      }

      const combined = [...(task.assignees || []), ...cleanAdditions]
      const assigneeVal = validateTaskAssignees({
        assigneeIds: combined,
        project,
        allUsers: draft.users,
      })
      if (!assigneeVal.valid) {
        throw createServiceError(assigneeVal.reason, 400)
      }

      const nowIso = new Date().toISOString()
      task.assignees = assigneeVal.assigneeIds
      task.updatedAt = nowIso

      for (const uid of cleanAdditions) {
        draft.taskEvents.push({
          _id: generateMockObjectId(),
          task: task._id,
          actor: currentUser._id,
          eventType: 'assigned',
          field: 'assignees',
          oldValue: null,
          newValue: uid,
          commentBody: null,
          createdAt: nowIso,
        })
      }

      const allProjectTasks = draft.tasks.filter(
        (t) => t.project === project._id,
      )
      return enrichTask(task, project, draft.users, allProjectTasks)
    })
  },

  async unassignUser(taskId, userIdToRemove, currentUser) {
    const cleanId = String(userIdToRemove || '').trim()

    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.delete(
        `/tasks/${taskId}/assignees/${cleanId}`,
      )
      return response.data.task
    }

    await delay()
    assertAuthenticated(currentUser)

    if (!cleanId) {
      throw createServiceError('User ID is required.', 400)
    }

    return mockStore.transact((draft) => {
      const actor = assertAuthenticated(currentUser, draft.users)
      const task = draft.tasks.find((t) => t._id === taskId)
      if (!task) throw createServiceError('Task not found.', 404)

      const project = draft.projects.find((p) => p._id === task.project)
      assertProjectAccess(project, actor)
      assertMutableTaskAndProject(task, project)

      if (!(task.assignees || []).includes(cleanId)) {
        throw createServiceError('User is not assigned to this task.', 400)
      }

      const nowIso = new Date().toISOString()
      task.assignees = task.assignees.filter((id) => id !== cleanId)
      if (Array.isArray(task.alertDismissals)) {
        task.alertDismissals = task.alertDismissals.filter(
          (entry) => entry.user !== cleanId,
        )
      }
      task.updatedAt = nowIso

      draft.taskEvents.push({
        _id: generateMockObjectId(),
        task: task._id,
        actor: currentUser._id,
        eventType: 'unassigned',
        field: 'assignees',
        oldValue: cleanId,
        newValue: null,
        commentBody: null,
        createdAt: nowIso,
      })

      const allProjectTasks = draft.tasks.filter(
        (t) => t.project === project._id,
      )
      return enrichTask(task, project, draft.users, allProjectTasks)
    })
  },

  async addTaskDependency(taskId, blockerTaskId, currentUser) {
    const cleanBlockerId = String(blockerTaskId || '').trim()

    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.post(`/tasks/${taskId}/dependencies`, {
        blockerTaskId: cleanBlockerId,
      })
      return response.data.task
    }

    await delay()
    assertAuthenticated(currentUser)

    if (!cleanBlockerId) {
      throw createServiceError('Blocking task ID is required.', 400)
    }

    return mockStore.transact((draft) => {
      const actor = assertAuthenticated(currentUser, draft.users)
      const task = draft.tasks.find((t) => t._id === taskId)
      if (!task) throw createServiceError('Task not found.', 404)

      const project = draft.projects.find((p) => p._id === task.project)
      assertProjectAccess(project, actor)
      assertMutableTaskAndProject(task, project)

      if ((task.blockedBy || []).includes(cleanBlockerId)) {
        throw createServiceError(
          'This blocking dependency is already linked.',
          409,
        )
      }

      const combined = [...(task.blockedBy || []), cleanBlockerId]
      const depVal = validateTaskDependencies({
        taskId: task._id,
        taskKey: task.taskKey,
        projectId: project._id,
        projectKey: project.key,
        blockerIds: combined,
        allTasks: draft.tasks,
      })
      if (!depVal.valid) {
        throw createServiceError(depVal.reason, 400)
      }

      const blockerTask = draft.tasks.find((t) => t._id === cleanBlockerId)
      const nowIso = new Date().toISOString()
      task.blockedBy = depVal.blockerIds
      task.updatedAt = nowIso

      draft.taskEvents.push({
        _id: generateMockObjectId(),
        task: task._id,
        actor: currentUser._id,
        eventType: 'dependency_added',
        field: 'blockedBy',
        oldValue: null,
        newValue: cleanBlockerId,
        commentBody: null,
        metadata: { blockerTaskKey: blockerTask?.taskKey || null },
        createdAt: nowIso,
      })

      const allProjectTasks = draft.tasks.filter(
        (t) => t.project === project._id,
      )
      return enrichTask(task, project, draft.users, allProjectTasks)
    })
  },

  async removeTaskDependency(taskId, blockerTaskId, currentUser) {
    const cleanBlockerId = String(blockerTaskId || '').trim()

    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.delete(
        `/tasks/${taskId}/dependencies/${cleanBlockerId}`,
      )
      return response.data.task
    }

    await delay()
    assertAuthenticated(currentUser)

    if (!cleanBlockerId) {
      throw createServiceError('Blocking task ID is required.', 400)
    }

    return mockStore.transact((draft) => {
      const actor = assertAuthenticated(currentUser, draft.users)
      const task = draft.tasks.find((t) => t._id === taskId)
      if (!task) throw createServiceError('Task not found.', 404)

      const project = draft.projects.find((p) => p._id === task.project)
      assertProjectAccess(project, actor)
      assertMutableTaskAndProject(task, project)

      if (!(task.blockedBy || []).includes(cleanBlockerId)) {
        throw createServiceError(
          'Specified task is not a blocking dependency of this task.',
          400,
        )
      }

      const blockerTask = draft.tasks.find((t) => t._id === cleanBlockerId)
      const nowIso = new Date().toISOString()
      task.blockedBy = task.blockedBy.filter((id) => id !== cleanBlockerId)
      task.updatedAt = nowIso

      draft.taskEvents.push({
        _id: generateMockObjectId(),
        task: task._id,
        actor: currentUser._id,
        eventType: 'dependency_removed',
        field: 'blockedBy',
        oldValue: cleanBlockerId,
        newValue: null,
        commentBody: null,
        metadata: { blockerTaskKey: blockerTask?.taskKey || null },
        createdAt: nowIso,
      })

      const allProjectTasks = draft.tasks.filter(
        (t) => t.project === project._id,
      )
      return enrichTask(task, project, draft.users, allProjectTasks)
    })
  },

  async deleteTask(taskId, currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.delete(`/tasks/${taskId}`)
      return response.data.task
    }

    await delay()
    assertAuthenticated(currentUser)

    return mockStore.transact((draft) => {
      assertManager(currentUser, draft.users)
      const task = draft.tasks.find((t) => t._id === taskId)
      if (!task) {
        throw createServiceError('Task not found.', 404)
      }
      if (task.isDeleted) {
        throw createServiceError('Task has already been deleted.', 400)
      }

      const project = draft.projects.find((p) => p._id === task.project)
      if (!project) {
        throw createServiceError('Parent project not found.', 404)
      }
      if (project.isArchived) {
        throw createServiceError(
          'Archived projects are read-only. Restore the project before deleting tasks.',
          400,
        )
      }

      // Safe blocker deletion policy: reject deletion while any active non-deleted task depends on this task
      const activeDependents = draft.tasks.filter(
        (other) =>
          !other.isDeleted &&
          other._id !== task._id &&
          Array.isArray(other.blockedBy) &&
          other.blockedBy.includes(task._id),
      )

      if (activeDependents.length > 0) {
        const dependentKeys = activeDependents
          .map((d) => d.taskKey)
          .join(', ')
        throw createServiceError(
          `Cannot delete ${task.taskKey} while active project tasks depend on it: ${dependentKeys}. Remove those dependency links first.`,
          409,
        )
      }

      const nowIso = new Date().toISOString()
      const previousStatus = task.status
      task.isDeleted = true
      task.deletedAt = nowIso
      task.deletedBy = currentUser._id
      task.updatedAt = nowIso
      project.updatedAt = nowIso

      // Preserve all prior audit events and append an immutable deletion audit record
      draft.taskEvents.push({
        _id: generateMockObjectId(),
        task: task._id,
        actor: currentUser._id,
        eventType: 'task_deleted',
        field: null,
        oldValue: previousStatus,
        newValue: 'Deleted',
        commentBody: null,
        createdAt: nowIso,
      })

      const allProjectTasks = draft.tasks.filter(
        (t) => t.project === project._id,
      )
      return enrichTask(task, project, draft.users, allProjectTasks)
    })
  },

  async getTaskEvents(taskId, currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get(`/tasks/${taskId}/activity`)
      return response.data.events
    }

    await delay(50)
    assertAuthenticated(currentUser)

    const { projects, tasks, taskEvents, users } = mockStore.getState()
    const actor = assertAuthenticated(currentUser, users)
    const task = tasks.find((t) => t._id === taskId)
    if (!task) return []

    const project = projects.find((p) => p._id === task.project)
    assertProjectAccess(project, actor)

    const userMap = new Map(users.map((u) => [u._id, u]))
    const taskMap = new Map(tasks.map((t) => [t._id, t]))

    return taskEvents
      .filter((event) => event.task === taskId)
      .sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() ||
          String(a._id).localeCompare(String(b._id)),
      )
      .map((event) => enrichTimelineEvent(event, userMap, taskMap))
  },

  async addTaskComment(taskId, commentBody, currentUser) {
    const trimmed = String(commentBody || '').trim()

    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.post(`/tasks/${taskId}/comments`, {
        commentBody: trimmed,
      })
      return response.data
    }

    await delay(80)
    assertAuthenticated(currentUser)

    if (!trimmed) {
      throw createServiceError('Comment cannot be empty.', 400)
    }
    if (trimmed.length > 2000) {
      throw createServiceError(
        'Comment must be 2000 characters or fewer.',
        400,
      )
    }

    return mockStore.transact((draft) => {
      const actor = assertAuthenticated(currentUser, draft.users)
      const task = draft.tasks.find((t) => t._id === taskId)
      if (!task) throw createServiceError('Task not found.', 404)

      const project = draft.projects.find((p) => p._id === task.project)
      assertProjectAccess(project, actor)
      assertMutableTaskAndProject(task, project)

      const nowIso = new Date().toISOString()
      const newEvent = {
        _id: generateMockObjectId(),
        task: task._id,
        actor: currentUser._id,
        eventType: 'comment',
        field: null,
        oldValue: null,
        newValue: null,
        commentBody: trimmed,
        createdAt: nowIso,
      }

      draft.taskEvents.push(newEvent)
      task.updatedAt = nowIso

      const userMap = new Map(draft.users.map((u) => [u._id, u]))
      const taskMap = new Map(draft.tasks.map((t) => [t._id, t]))
      const allProjectTasks = draft.tasks.filter(
        (t) => t.project === project._id,
      )

      return {
        event: enrichTimelineEvent(newEvent, userMap, taskMap),
        task: enrichTask(task, project, draft.users, allProjectTasks),
      }
    })
  },
}
