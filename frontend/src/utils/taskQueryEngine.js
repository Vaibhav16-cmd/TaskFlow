import { TASK_PRIORITIES, TASK_STATUSES } from '../constants/taskConstants.js'
import { isPastDue } from './dateUtils.js'

export const DEFAULT_TASK_PAGE_SIZE = 8
export const TASK_PAGE_SIZE_OPTIONS = [5, 8, 15, 25]

export const TASK_SORT_FIELDS = {
  UPDATED_AT: 'updatedAt',
  DUE_DATE: 'dueDate',
  PRIORITY: 'priority',
}

const PRIORITY_WEIGHT = {
  [TASK_PRIORITIES.LOW]: 1,
  [TASK_PRIORITIES.MEDIUM]: 2,
  [TASK_PRIORITIES.HIGH]: 3,
  [TASK_PRIORITIES.URGENT]: 4,
}

/**
 * Checks whether a task is currently overdue relative to `nowMs`.
 * Completed tasks (`Done`) and tasks without a due date are never overdue.
 */
export function isTaskOverdue(task, nowMs = Date.now()) {
  if (!task || task.isDeleted) return false
  if (task.status === TASK_STATUSES.DONE) return false
  return isPastDue(task.dueDate, nowMs)
}

/**
 * Deterministic comparator supporting `dueDate`, `priority`, and `updatedAt`.
 * - Missing due dates (`dueDate === null`) always sort last (`NULLS LAST`) in both
 *   ascending and descending order so unscheduled backlog tasks never obscure deadlines.
 * - Ties break deterministically by `updatedAt` (desc), numeric `taskKey` (asc), and `_id` (asc).
 */
export function compareTasksDeterministically(
  a,
  b,
  sortBy = TASK_SORT_FIELDS.UPDATED_AT,
  sortOrder = 'desc',
) {
  const direction = sortOrder === 'asc' ? 1 : -1

  if (sortBy === TASK_SORT_FIELDS.DUE_DATE) {
    const aHasDue = Boolean(a.dueDate)
    const bHasDue = Boolean(b.dueDate)

    if (aHasDue && !bHasDue) return -1
    if (!aHasDue && bHasDue) return 1

    if (aHasDue && bHasDue) {
      const diff =
        new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
      if (diff !== 0) return diff * direction
    }
  } else if (sortBy === TASK_SORT_FIELDS.PRIORITY) {
    const aWeight = PRIORITY_WEIGHT[a.priority] || 0
    const bWeight = PRIORITY_WEIGHT[b.priority] || 0
    const diff = aWeight - bWeight
    if (diff !== 0) return diff * direction
  } else {
    const diff =
      new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
    if (diff !== 0) return diff * direction
  }

  // Deterministic tie-breakers
  const updatedDiff =
    new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  if (updatedDiff !== 0) return updatedDiff

  const keyCompare = String(a.taskKey || '').localeCompare(
    String(b.taskKey || ''),
    undefined,
    { numeric: true },
  )
  if (keyCompare !== 0) return keyCompare

  return String(a._id || '').localeCompare(String(b._id || ''))
}

/**
 * Applies search and multi-criteria filters BEFORE deterministic sorting.
 * Expects `tasks` already pre-scoped to accessible active projects and non-deleted records.
 */
export function filterAndSortTasks(
  tasks = [],
  query = {},
  nowMs = Date.now(),
) {
  const search = String(query.search || '')
    .trim()
    .toLowerCase()
  const projectId =
    query.project && query.project !== 'all' ? String(query.project).trim() : ''
  const status =
    query.status && query.status !== 'all' ? String(query.status).trim() : ''
  const assignee =
    query.assignee && query.assignee !== 'all'
      ? String(query.assignee).trim()
      : ''
  const priority =
    query.priority && query.priority !== 'all'
      ? String(query.priority).trim()
      : ''
  const overdueOnly =
    query.overdue === true ||
    query.overdue === 'true' ||
    query.overdueOnly === true ||
    query.overdueOnly === 'true'

  const sortBy = Object.values(TASK_SORT_FIELDS).includes(query.sortBy)
    ? query.sortBy
    : TASK_SORT_FIELDS.UPDATED_AT
  const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc'

  const matched = tasks.filter((task) => {
    if (task.isDeleted) return false

    if (search) {
      const inTitle = String(task.title || '')
        .toLowerCase()
        .includes(search)
      const inDescription = String(task.description || '')
        .toLowerCase()
        .includes(search)
      if (!inTitle && !inDescription) return false
    }

    if (projectId && task.project !== projectId) {
      return false
    }

    if (status && task.status !== status) {
      return false
    }

    if (assignee) {
      const assignees = Array.isArray(task.assignees) ? task.assignees : []
      if (assignee === 'unassigned') {
        if (assignees.length > 0) return false
      } else if (!assignees.includes(assignee)) {
        return false
      }
    }

    if (priority && task.priority !== priority) {
      return false
    }

    if (overdueOnly && !isTaskOverdue(task, nowMs)) {
      return false
    }

    return true
  })

  return [...matched].sort((a, b) =>
    compareTasksDeterministically(a, b, sortBy, sortOrder),
  )
}

/**
 * Slices a filtered + sorted task list into a paginated server-style response envelope.
 */
export function paginateTasks(sortedTasks = [], page = 1, limit = DEFAULT_TASK_PAGE_SIZE) {
  const parsedLimit = Number.parseInt(limit, 10)
  const safeLimit =
    Number.isFinite(parsedLimit) && parsedLimit > 0
      ? Math.min(parsedLimit, 100)
      : DEFAULT_TASK_PAGE_SIZE

  const totalItems = sortedTasks.length
  const totalPages = Math.max(1, Math.ceil(totalItems / safeLimit))

  const parsedPage = Number.parseInt(page, 10)
  const safePage =
    Number.isFinite(parsedPage) && parsedPage > 0
      ? Math.min(parsedPage, totalPages)
      : 1

  const startIndex = (safePage - 1) * safeLimit
  const pagedTasks = sortedTasks.slice(startIndex, startIndex + safeLimit)

  return {
    tasks: pagedTasks,
    pagination: {
      totalItems,
      page: safePage,
      limit: safeLimit,
      totalPages,
      hasPrevPage: safePage > 1,
      hasNextPage: safePage < totalPages,
    },
  }
}
