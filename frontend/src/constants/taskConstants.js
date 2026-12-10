export const ROLES = {
  MANAGER: 'manager',
  MEMBER: 'member',
}

export const TASK_STATUSES = {
  BACKLOG: 'Backlog',
  IN_PROGRESS: 'In Progress',
  IN_REVIEW: 'In Review',
  DONE: 'Done',
  BLOCKED: 'Blocked',
}

export const TASK_STATUS_LIST = [
  TASK_STATUSES.BACKLOG,
  TASK_STATUSES.IN_PROGRESS,
  TASK_STATUSES.IN_REVIEW,
  TASK_STATUSES.BLOCKED,
  TASK_STATUSES.DONE,
]

export const TASK_STATUS_COLORS = {
  [TASK_STATUSES.BACKLOG]: '#64748B',
  [TASK_STATUSES.IN_PROGRESS]: '#4F46E5',
  [TASK_STATUSES.IN_REVIEW]: '#F59E0B',
  [TASK_STATUSES.BLOCKED]: '#DC2626',
  [TASK_STATUSES.DONE]: '#16A34A',
}

export const TASK_PRIORITIES = {
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
  URGENT: 'urgent',
}

export const TASK_PRIORITY_LIST = [
  TASK_PRIORITIES.LOW,
  TASK_PRIORITIES.MEDIUM,
  TASK_PRIORITIES.HIGH,
  TASK_PRIORITIES.URGENT,
]

/**
 * Approved strict forward lifecycle transitions:
 * - Backlog -> In Progress
 * - In Progress -> In Review | Blocked
 * - In Review -> Done | Blocked
 * - Blocked -> exact previous status (blockedFromStatus)
 * - Done -> In Progress (reopen)
 */
export const getLegalNextStatuses = (status, blockedFromStatus = null) => {
  switch (status) {
    case TASK_STATUSES.BACKLOG:
      return [TASK_STATUSES.IN_PROGRESS]
    case TASK_STATUSES.IN_PROGRESS:
      return [TASK_STATUSES.IN_REVIEW, TASK_STATUSES.BLOCKED]
    case TASK_STATUSES.IN_REVIEW:
      return [TASK_STATUSES.DONE, TASK_STATUSES.BLOCKED]
    case TASK_STATUSES.BLOCKED:
      return blockedFromStatus ? [blockedFromStatus] : [TASK_STATUSES.IN_PROGRESS]
    case TASK_STATUSES.DONE:
      return [TASK_STATUSES.IN_PROGRESS]
    default:
      return []
  }
}
