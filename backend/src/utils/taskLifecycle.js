import mongoose from 'mongoose'
import {
  BLOCKED_ORIGIN_STATUSES,
  TASK_PRIORITY_LIST,
  TASK_STATUSES,
  TASK_STATUS_LIST,
} from '../constants/domainConstants.js'

/**
 * Reusable Server-Side Task Lifecycle, Dependency & Assignee Domain Engine.
 * Shared across Phase 10 single-task endpoints and future Phase 11 bulk task operations.
 */

export function getLegalNextStatuses(status, blockedFromStatus = null) {
  switch (status) {
    case TASK_STATUSES.BACKLOG:
      return [TASK_STATUSES.IN_PROGRESS]
    case TASK_STATUSES.IN_PROGRESS:
      return [TASK_STATUSES.IN_REVIEW, TASK_STATUSES.BLOCKED]
    case TASK_STATUSES.IN_REVIEW:
      return [TASK_STATUSES.DONE, TASK_STATUSES.BLOCKED]
    case TASK_STATUSES.BLOCKED:
      return BLOCKED_ORIGIN_STATUSES.includes(blockedFromStatus)
        ? [blockedFromStatus]
        : []
    case TASK_STATUSES.DONE:
      return [TASK_STATUSES.IN_PROGRESS]
    default:
      return []
  }
}

export function getUnfinishedBlockers(blockerTasks = []) {
  return blockerTasks.filter(
    (blocker) =>
      Boolean(blocker) &&
      !blocker.isDeleted &&
      blocker.status !== TASK_STATUSES.DONE,
  )
}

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
 * Validates a requested task status transition against strict lifecycle & blocker completion rules.
 * Returns `{ valid, statusCode, code, reason, nextFields, unfinishedBlockers }`.
 */
export function validateStatusTransition(
  task,
  nextStatus,
  blockerTasks = [],
  nowDate = new Date(),
) {
  if (!task) {
    return {
      valid: false,
      statusCode: 404,
      code: 'TASK_NOT_FOUND',
      reason: 'Task not found.',
    }
  }

  if (task.isDeleted) {
    return {
      valid: false,
      statusCode: 400,
      code: 'DELETED_TASK_READ_ONLY',
      reason: 'Deleted tasks are read-only and cannot change status.',
    }
  }

  if (typeof nextStatus !== 'string' || !TASK_STATUS_LIST.includes(nextStatus)) {
    return {
      valid: false,
      statusCode: 400,
      code: 'INVALID_STATUS',
      reason: `"${String(nextStatus ?? '')}" is not a valid task status.`,
    }
  }

  if (task.status === nextStatus) {
    return {
      valid: false,
      statusCode: 400,
      code: 'NO_OP_STATUS_TRANSITION',
      reason: `Task ${task.taskKey} is already in "${task.status}".`,
    }
  }

  if (
    task.status === TASK_STATUSES.BLOCKED &&
    !BLOCKED_ORIGIN_STATUSES.includes(task.blockedFromStatus)
  ) {
    return {
      valid: false,
      statusCode: 400,
      code: 'INVALID_BLOCKED_ORIGIN',
      reason: `Task ${task.taskKey} does not have a valid previous status to restore from Blocked.`,
    }
  }

  const allowedNext = getLegalNextStatuses(task.status, task.blockedFromStatus)
  if (!allowedNext.includes(nextStatus)) {
    const allowedText =
      allowedNext.length > 0 ? allowedNext.join(' or ') : 'none'
    return {
      valid: false,
      statusCode: 400,
      code: 'ILLEGAL_STATUS_TRANSITION',
      reason: `Illegal status transition from "${task.status}" to "${nextStatus}". Allowed next status: ${allowedText}.`,
    }
  }

  if (nextStatus === TASK_STATUSES.DONE) {
    const unfinished = getUnfinishedBlockers(blockerTasks)
    if (unfinished.length > 0) {
      const keys = unfinished.map((b) => b.taskKey).join(', ')
      return {
        valid: false,
        statusCode: 409,
        code: 'UNFINISHED_DEPENDENCIES',
        reason: `Cannot transition ${task.taskKey} to Done while blocking tasks remain unfinished: ${keys}.`,
        unfinishedBlockers: unfinished,
      }
    }
  }

  const nextBlockedFromStatus =
    nextStatus === TASK_STATUSES.BLOCKED ? task.status : null
  const nextCompletedAt =
    nextStatus === TASK_STATUSES.DONE ? nowDate : null

  return {
    valid: true,
    statusCode: 200,
    code: null,
    reason: null,
    nextFields: {
      status: nextStatus,
      blockedFromStatus: nextBlockedFromStatus,
      completedAt: nextCompletedAt,
    },
  }
}

export function isValidTaskPriority(priority) {
  return typeof priority === 'string' && TASK_PRIORITY_LIST.includes(priority)
}

/**
 * Normalizes an optional due date (`null`, `""`, `YYYY-MM-DD`, or ISO-8601 timestamp).
 * Rejects non-string/non-null types and rolled-over impossible calendar dates (e.g. `2026-02-30`).
 */
export function normalizeTaskDueDate(rawDueDate) {
  if (rawDueDate === null || rawDueDate === '') {
    return { valid: true, date: null, iso: null }
  }

  if (typeof rawDueDate !== 'string') {
    return {
      valid: false,
      code: 'INVALID_DUE_DATE',
      reason: 'Due date must be an ISO date string, YYYY-MM-DD, or null.',
    }
  }

  const trimmed = rawDueDate.trim()
  if (!trimmed) {
    return { valid: true, date: null, iso: null }
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T18:00:00.000Z`)
    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== trimmed
    ) {
      return {
        valid: false,
        code: 'INVALID_DUE_DATE',
        reason: 'Enter a valid calendar due date.',
      }
    }
    return { valid: true, date: parsed, iso: parsed.toISOString() }
  }

  const isoPrefixMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})T/)
  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) {
    return {
      valid: false,
      code: 'INVALID_DUE_DATE',
      reason: 'Enter a valid due date.',
    }
  }
  if (
    isoPrefixMatch &&
    !trimmed.endsWith('Z') === false &&
    parsed.toISOString().slice(0, 10) !== isoPrefixMatch[1]
  ) {
    return {
      valid: false,
      code: 'INVALID_DUE_DATE',
      reason: 'Enter a valid calendar due date.',
    }
  }

  return { valid: true, date: parsed, iso: parsed.toISOString() }
}

/**
 * Validates assignee IDs for format, uniqueness, user existence, and project membership.
 */
export function validateTaskAssignees({
  assigneeIds,
  project,
  userDocsById,
}) {
  if (!Array.isArray(assigneeIds)) {
    return {
      valid: false,
      code: 'INVALID_ASSIGNEES',
      reason: 'Assignees must be provided as an array of user IDs.',
    }
  }

  const normalizedIds = []
  for (const rawId of assigneeIds) {
    const str = typeof rawId === 'string' ? rawId.trim() : ''
    if (!str || !mongoose.Types.ObjectId.isValid(str)) {
      return {
        valid: false,
        code: 'INVALID_IDENTIFIER',
        reason: 'Every assignee ID must be a valid 24-character ObjectId.',
      }
    }
    normalizedIds.push(str)
  }

  const uniqueSet = new Set(normalizedIds)
  if (uniqueSet.size !== normalizedIds.length) {
    return {
      valid: false,
      code: 'DUPLICATE_ASSIGNEES',
      reason: 'Duplicate task assignees are not allowed.',
    }
  }

  const projectMemberSet = new Set(
    (project?.members || []).map((id) => String(id)),
  )

  for (const uid of normalizedIds) {
    const userDoc = userDocsById.get(uid)
    if (!userDoc) {
      return {
        valid: false,
        code: 'ASSIGNEE_NOT_FOUND',
        reason: 'One or more selected assignees do not exist.',
      }
    }
    if (!projectMemberSet.has(uid)) {
      return {
        valid: false,
        code: 'ASSIGNEE_NOT_IN_PROJECT',
        reason: `${userDoc.name} is not a member of project ${project?.key || ''}. Only project members may be assigned.`,
      }
    }
  }

  return {
    valid: true,
    code: null,
    reason: null,
    assigneeIds: normalizedIds,
  }
}

/**
 * Validates `blockedBy` IDs for format, uniqueness, non-self, existence, active status,
 * same-project membership, and direct reciprocal dependency loops.
 * Note: Transitive multi-hop cycle detection (>2 hops) is an optional stretch feature
 * intentionally omitted per assignment scope.
 */
export function validateTaskDependencies({
  taskId = null,
  taskKey = 'Task',
  projectId,
  projectKey = 'project',
  blockerIds,
  blockerDocsById,
}) {
  if (!Array.isArray(blockerIds)) {
    return {
      valid: false,
      code: 'INVALID_DEPENDENCIES',
      reason: 'Blocking dependencies must be provided as an array of task IDs.',
    }
  }

  const normalizedIds = []
  for (const rawId of blockerIds) {
    const str = typeof rawId === 'string' ? rawId.trim() : ''
    if (!str || !mongoose.Types.ObjectId.isValid(str)) {
      return {
        valid: false,
        code: 'INVALID_IDENTIFIER',
        reason: 'Every blocking task ID must be a valid 24-character ObjectId.',
      }
    }
    normalizedIds.push(str)
  }

  const uniqueSet = new Set(normalizedIds)
  if (uniqueSet.size !== normalizedIds.length) {
    return {
      valid: false,
      code: 'DUPLICATE_DEPENDENCIES',
      reason: 'Duplicate blocking task dependencies are not allowed.',
    }
  }

  const selfIdStr = taskId ? String(taskId) : null
  if (selfIdStr && uniqueSet.has(selfIdStr)) {
    return {
      valid: false,
      code: 'SELF_DEPENDENCY',
      reason: `${taskKey} cannot depend on itself.`,
    }
  }

  const projectIdStr = String(projectId)

  for (const blockerId of normalizedIds) {
    const target = blockerDocsById.get(blockerId)
    if (!target || target.isDeleted) {
      return {
        valid: false,
        code: 'DEPENDENCY_NOT_FOUND',
        reason: 'Selected blocking task does not exist or has been deleted.',
      }
    }

    if (String(target.project) !== projectIdStr) {
      return {
        valid: false,
        code: 'CROSS_PROJECT_DEPENDENCY',
        reason: `Blocking task ${target.taskKey} belongs to a different project. Dependencies must remain inside ${projectKey}.`,
      }
    }

    if (
      selfIdStr &&
      Array.isArray(target.blockedBy) &&
      target.blockedBy.some((id) => String(id) === selfIdStr)
    ) {
      return {
        valid: false,
        code: 'RECIPROCAL_DEPENDENCY',
        reason: `Direct circular dependency rejected: ${target.taskKey} already depends on ${taskKey}.`,
      }
    }
  }

  return {
    valid: true,
    code: null,
    reason: null,
    blockerIds: normalizedIds,
  }
}
