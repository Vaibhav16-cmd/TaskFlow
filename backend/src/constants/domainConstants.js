export const ROLES = Object.freeze({
  MANAGER: 'manager',
  MEMBER: 'member',
})

export const ROLE_LIST = Object.freeze([ROLES.MANAGER, ROLES.MEMBER])

export const TASK_STATUSES = Object.freeze({
  BACKLOG: 'Backlog',
  IN_PROGRESS: 'In Progress',
  IN_REVIEW: 'In Review',
  BLOCKED: 'Blocked',
  DONE: 'Done',
})

export const TASK_STATUS_LIST = Object.freeze([
  TASK_STATUSES.BACKLOG,
  TASK_STATUSES.IN_PROGRESS,
  TASK_STATUSES.IN_REVIEW,
  TASK_STATUSES.BLOCKED,
  TASK_STATUSES.DONE,
])

export const BLOCKED_ORIGIN_STATUSES = Object.freeze([
  TASK_STATUSES.IN_PROGRESS,
  TASK_STATUSES.IN_REVIEW,
])

export const TASK_PRIORITIES = Object.freeze({
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
  URGENT: 'urgent',
})

export const TASK_PRIORITY_LIST = Object.freeze([
  TASK_PRIORITIES.LOW,
  TASK_PRIORITIES.MEDIUM,
  TASK_PRIORITIES.HIGH,
  TASK_PRIORITIES.URGENT,
])

export const TASK_EVENT_TYPES = Object.freeze({
  TASK_CREATED: 'task_created',
  FIELD_CHANGED: 'field_changed',
  ASSIGNED: 'assigned',
  UNASSIGNED: 'unassigned',
  DEPENDENCY_ADDED: 'dependency_added',
  DEPENDENCY_REMOVED: 'dependency_removed',
  COMMENT: 'comment',
  TASK_DELETED: 'task_deleted',
})

export const TASK_EVENT_TYPE_LIST = Object.freeze(
  Object.values(TASK_EVENT_TYPES),
)

export const PROJECT_KEY_REGEX = /^[A-Z][A-Z0-9]{1,5}$/
export const TASK_KEY_REGEX = /^[A-Z][A-Z0-9]{1,5}-[1-9][0-9]*$/
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/
