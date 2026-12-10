import {
  TASK_PRIORITY_LIST,
  TASK_STATUSES,
  TASK_STATUS_LIST,
  getLegalNextStatuses,
} from '../constants/taskConstants.js'

/**
 * Centralized Task Lifecycle & Dependency Rule Engine.
 *
 * Reusable across:
 * - `taskService` (Day 1 stateful mock operations)
 * - React UI controls (`TaskStatusControls`, `TaskFormModal`)
 * - Phase 6 bulk task operations (per-task validation & partial-success reporting)
 * - Planned Day 2 Express + Mongoose backend validation
 *
 * Reopened Blocker Policy:
 * - Finishing a blocking task never automatically transitions a dependent task to `Done`.
 * - If a previously completed blocking task is reopened (`Done -> In Progress`):
 *   1. Any unfinished dependent task immediately treats that blocker as unfinished again
 *      and is prevented from transitioning `In Review -> Done` until the blocker finishes again.
 *   2. Any dependent task that was already lawfully `Done` remains `Done` (status is never
 *      silently mutated behind the scenes), while the UI surfaces an upstream-reopened warning
 *      so a user can explicitly reopen the dependent task if rework is required.
 */

export function getUnfinishedBlockers(blockerTasks = []) {
  return blockerTasks.filter(
    (blocker) =>
      Boolean(blocker) &&
      !blocker.isDeleted &&
      blocker.status !== TASK_STATUSES.DONE,
  )
}

/**
 * Computes legal next status action descriptors for UI controls and service checks.
 */
export function getTaskTransitionOptions(task, blockerTasks = []) {
  if (!task || task.isDeleted) return []

  const legalStatuses = getLegalNextStatuses(
    task.status,
    task.blockedFromStatus,
  )
  const unfinishedBlockers = getUnfinishedBlockers(blockerTasks)
  const unfinishedKeys = unfinishedBlockers.map((b) => b.taskKey)

  return legalStatuses.map((targetStatus) => {
    const isCompletionMove = targetStatus === TASK_STATUSES.DONE
    const isBlockedByDependencies =
      isCompletionMove && unfinishedBlockers.length > 0

    let actionLabel = `Move to ${targetStatus}`
    if (
      task.status === TASK_STATUSES.BACKLOG &&
      targetStatus === TASK_STATUSES.IN_PROGRESS
    ) {
      actionLabel = 'Start Work (In Progress)'
    } else if (
      task.status === TASK_STATUSES.IN_PROGRESS &&
      targetStatus === TASK_STATUSES.IN_REVIEW
    ) {
      actionLabel = 'Submit for Review'
    } else if (targetStatus === TASK_STATUSES.BLOCKED) {
      actionLabel = 'Mark Blocked'
    } else if (task.status === TASK_STATUSES.BLOCKED) {
      actionLabel = `Unblock → ${targetStatus}`
    } else if (
      task.status === TASK_STATUSES.IN_REVIEW &&
      targetStatus === TASK_STATUSES.DONE
    ) {
      actionLabel = 'Mark Done'
    } else if (
      task.status === TASK_STATUSES.DONE &&
      targetStatus === TASK_STATUSES.IN_PROGRESS
    ) {
      actionLabel = 'Reopen → In Progress'
    }

    return {
      targetStatus,
      actionLabel,
      disabled: isBlockedByDependencies,
      disabledReason: isBlockedByDependencies
        ? `Cannot mark ${task.taskKey} Done until blocking ${
            unfinishedKeys.length === 1 ? 'task is' : 'tasks are'
          } completed: ${unfinishedKeys.join(', ')}.`
        : null,
    }
  })
}

/**
 * Validates a status transition and returns `{ valid, reason, nextFields }`.
 */
export function validateStatusTransition(
  task,
  nextStatus,
  blockerTasks = [],
  nowIso = new Date().toISOString(),
) {
  if (!task) {
    return { valid: false, reason: 'Task does not exist.' }
  }

  if (task.isDeleted) {
    return { valid: false, reason: 'Deleted tasks cannot change status.' }
  }

  if (!TASK_STATUS_LIST.includes(nextStatus)) {
    return {
      valid: false,
      reason: `"${nextStatus}" is not a valid task status.`,
    }
  }

  if (task.status === nextStatus) {
    return {
      valid: false,
      reason: `Task ${task.taskKey} is already in ${task.status}.`,
    }
  }

  if (
    task.status === TASK_STATUSES.BLOCKED &&
    (!task.blockedFromStatus ||
      ![TASK_STATUSES.IN_PROGRESS, TASK_STATUSES.IN_REVIEW].includes(
        task.blockedFromStatus,
      ))
  ) {
    return {
      valid: false,
      reason: `Task ${task.taskKey} is missing a valid previous status to unblock into.`,
    }
  }

  const allowedNext = getLegalNextStatuses(task.status, task.blockedFromStatus)
  if (!allowedNext.includes(nextStatus)) {
    const allowedText =
      allowedNext.length > 0 ? allowedNext.join(' or ') : 'none'
    return {
      valid: false,
      reason: `Illegal status transition from "${task.status}" to "${nextStatus}". Allowed next status: ${allowedText}.`,
    }
  }

  if (nextStatus === TASK_STATUSES.DONE) {
    const unfinished = getUnfinishedBlockers(blockerTasks)
    if (unfinished.length > 0) {
      const keys = unfinished.map((b) => b.taskKey).join(', ')
      return {
        valid: false,
        reason: `Cannot transition ${task.taskKey} to Done while blocking tasks remain unfinished: ${keys}.`,
        unfinishedBlockers: unfinished,
      }
    }
  }

  let nextBlockedFromStatus = null
  if (nextStatus === TASK_STATUSES.BLOCKED) {
    nextBlockedFromStatus = task.status
  }

  let nextCompletedAt = null
  if (nextStatus === TASK_STATUSES.DONE) {
    nextCompletedAt = nowIso
  }

  return {
    valid: true,
    reason: null,
    nextFields: {
      status: nextStatus,
      blockedFromStatus: nextBlockedFromStatus,
      completedAt: nextCompletedAt,
    },
  }
}

/**
 * Validates `blockedBy` IDs against same-project, non-deleted, non-duplicate,
 * non-self, and non-reciprocal dependency rules.
 */
export function validateTaskDependencies({
  taskId = null,
  taskKey = 'Task',
  projectId,
  projectKey = 'project',
  blockerIds = [],
  allTasks = [],
}) {
  if (!Array.isArray(blockerIds)) {
    return {
      valid: false,
      reason: 'Blocking dependencies must be provided as an array.',
    }
  }

  const normalizedIds = blockerIds.map((id) => String(id || '').trim())
  if (normalizedIds.some((id) => !id)) {
    return {
      valid: false,
      reason: 'Invalid empty dependency task identifier.',
    }
  }

  const uniqueSet = new Set(normalizedIds)
  if (uniqueSet.size !== normalizedIds.length) {
    return {
      valid: false,
      reason: 'Duplicate blocking task dependencies are not allowed.',
    }
  }

  if (taskId && uniqueSet.has(taskId)) {
    return {
      valid: false,
      reason: `${taskKey} cannot depend on itself.`,
    }
  }

  const taskMap = new Map(allTasks.map((t) => [t._id, t]))

  for (const blockerId of normalizedIds) {
    const target = taskMap.get(blockerId)
    if (!target || target.isDeleted) {
      return {
        valid: false,
        reason: 'Selected blocking task does not exist or has been deleted.',
      }
    }

    if (target.project !== projectId) {
      return {
        valid: false,
        reason: `Blocking task ${target.taskKey} belongs to a different project. Dependencies must remain inside ${projectKey}.`,
      }
    }

    if (
      taskId &&
      Array.isArray(target.blockedBy) &&
      target.blockedBy.includes(taskId)
    ) {
      return {
        valid: false,
        reason: `Direct circular dependency rejected: ${target.taskKey} already depends on ${taskKey}.`,
      }
    }
  }

  return {
    valid: true,
    reason: null,
    blockerIds: normalizedIds,
  }
}

/**
 * Validates `assignees` IDs against project membership and duplicate rules.
 */
export function validateTaskAssignees({
  assigneeIds = [],
  project,
  allUsers = [],
}) {
  if (!Array.isArray(assigneeIds)) {
    return {
      valid: false,
      reason: 'Assignees must be provided as an array.',
    }
  }

  const normalizedIds = assigneeIds.map((id) => String(id || '').trim())
  if (normalizedIds.some((id) => !id)) {
    return {
      valid: false,
      reason: 'Invalid empty assignee user identifier.',
    }
  }

  const uniqueSet = new Set(normalizedIds)
  if (uniqueSet.size !== normalizedIds.length) {
    return {
      valid: false,
      reason: 'Duplicate task assignees are not allowed.',
    }
  }

  const userMap = new Map(allUsers.map((u) => [u._id, u]))
  const projectMemberSet = new Set(project?.members || [])

  for (const uid of normalizedIds) {
    const user = userMap.get(uid)
    if (!user) {
      return {
        valid: false,
        reason: 'Selected assignee does not exist.',
      }
    }
    if (!projectMemberSet.has(uid)) {
      return {
        valid: false,
        reason: `${user.name} is not a member of project ${project?.key || ''}. Only project members may be assigned.`,
      }
    }
  }

  return {
    valid: true,
    reason: null,
    assigneeIds: normalizedIds,
  }
}

/**
 * Validates priority string.
 */
export function isValidTaskPriority(priority) {
  return TASK_PRIORITY_LIST.includes(priority)
}

/**
 * Parses and normalizes an optional dueDate value (date input `YYYY-MM-DD` or ISO timestamp)
 * into a canonical UTC ISO string (or `null` when empty).
 * Date-only strings (`YYYY-MM-DD`) normalize to `YYYY-MM-DDT18:00:00.000Z` to align with fixtures.
 */
export function normalizeTaskDueDate(rawDueDate) {
  if (rawDueDate === null || rawDueDate === undefined || rawDueDate === '') {
    return { valid: true, iso: null }
  }

  const str = String(rawDueDate).trim()
  if (!str) {
    return { valid: true, iso: null }
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const parsed = new Date(`${str}T18:00:00.000Z`)
    if (Number.isNaN(parsed.getTime())) {
      return { valid: false, reason: 'Enter a valid due date.' }
    }
    return { valid: true, iso: parsed.toISOString() }
  }

  const parsed = new Date(str)
  if (Number.isNaN(parsed.getTime())) {
    return { valid: false, reason: 'Enter a valid due date.' }
  }
  return { valid: true, iso: parsed.toISOString() }
}
