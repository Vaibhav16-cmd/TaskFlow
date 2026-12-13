import { isTaskOverdue } from './taskQueryEngine.js'

/**
 * Protects against OWASP CSV / Spreadsheet Formula Injection (DDE / `=CMD()` attacks)
 * and applies RFC-4180 quoting for commas, double quotes, and multiline strings.
 */
export function escapeCsvCell(rawValue) {
  if (rawValue === null || rawValue === undefined) {
    return ''
  }

  let text = String(rawValue)

  // Neutralize leading formula triggers (=, +, -, @, tab, CR), even after leading spaces
  if (/^[=+\-@\t\r]/.test(text) || /^[\t\r ]+[=+\-@]/.test(text)) {
    text = `'${text}`
  }

  const requiresQuotes = /[",\r\n]/.test(text)
  if (requiresQuotes) {
    return `"${text.replace(/"/g, '""')}"`
  }

  return text
}

const CSV_HEADERS = [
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
]

/**
 * Generates an RFC-4180 CSV string for an array of enriched tasks.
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
    const overdueFlag = isTaskOverdue(task, nowMs) ? 'Yes' : 'No'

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

/**
 * Triggers a client-side `.csv` file download in the browser.
 */
export function downloadCsvBlob(csvContent, filename = 'taskflow-tasks.csv') {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') {
    return false
  }

  const blob = csvContent instanceof Blob
    ? csvContent
    : new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.setAttribute('download', filename)
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
  return true
}
