import { TASK_STATUSES } from '../constants/domainConstants.js'

export const CSV_HEADERS = Object.freeze([
  'Task Key',
  'Project Key',
  'Project Name',
  'Title',
  'Description',
  'Status',
  'Priority',
  'Assignees',
  'Due Date',
  'Overdue',
  'Last Updated',
])

/**
 * Checks whether an enriched or lean task record is currently overdue relative to `nowMs`.
 * Completed tasks (`Done`), soft-deleted tasks, and tasks without a due date are never overdue.
 */
export function isTaskOverdueAt(task, nowMs = Date.now()) {
  if (!task || task.isDeleted) return false
  if (task.status === TASK_STATUSES.DONE) return false
  if (!task.dueDate) return false
  const dueMs = new Date(task.dueDate).getTime()
  return Number.isFinite(dueMs) && dueMs < nowMs
}

/**
 * Protects against OWASP CSV / Spreadsheet Formula Injection (DDE / `=CMD()` attacks)
 * and applies RFC-4180 quoting for commas, double quotes, and multiline strings.
 */
export function escapeCsvCell(rawValue) {
  if (rawValue === null || rawValue === undefined) {
    return ''
  }

  let text = String(rawValue)

  // Prefix spreadsheet formula markers and leading control characters with an apostrophe.
  if (/^[\t\r\n]/.test(text) || /^[=+\-@＝＋－＠]/u.test(text.trimStart())) {
    text = `'${text}`
  }

  const requiresQuotes = /[",\r\n]/.test(text)
  if (requiresQuotes) {
    return `"${text.replace(/"/g, '""')}"`
  }

  return text
}

/**
 * Generates an RFC-4180 CSV string (`\r\n` line endings) for an array of enriched TaskDTO records.
 * Returns only the header row when `tasks` is empty.
 */
export function generateTasksCsv(tasks = [], nowMs = Date.now()) {
  const headerLine = CSV_HEADERS.map(escapeCsvCell).join(',')

  const rows = tasks.map((task) => {
    const assigneeNames =
      Array.isArray(task.assigneeDetails) && task.assigneeDetails.length > 0
        ? task.assigneeDetails.map((u) => u.name).join('; ')
        : 'Unassigned'

    const dueDateDisplay = task.dueDate
      ? new Date(task.dueDate).toISOString().slice(0, 10)
      : ''
    const updatedDisplay = task.updatedAt
      ? new Date(task.updatedAt).toISOString()
      : ''
    const overdueFlag = isTaskOverdueAt(task, nowMs) ? 'Yes' : 'No'

    const cols = [
      task.taskKey || '',
      task.projectDetails?.key || '',
      task.projectDetails?.name || '',
      task.title || '',
      task.description || '',
      task.status || '',
      task.priority || '',
      assigneeNames,
      dueDateDisplay,
      overdueFlag,
      updatedDisplay,
    ]

    return cols.map(escapeCsvCell).join(',')
  })

  return [headerLine, ...rows].join('\r\n')
}
