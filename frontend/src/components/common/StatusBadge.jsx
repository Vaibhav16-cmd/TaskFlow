import { TASK_STATUSES } from '../../constants/taskConstants.js'

const STATUS_STYLES = {
  [TASK_STATUSES.BACKLOG]: 'bg-slate-100 text-slate-700 border-slate-200',
  [TASK_STATUSES.IN_PROGRESS]: 'bg-indigo-50 text-primary border-indigo-200',
  [TASK_STATUSES.IN_REVIEW]: 'bg-amber-50 text-amber-700 border-amber-200',
  [TASK_STATUSES.DONE]: 'bg-green-50 text-success border-green-200',
  [TASK_STATUSES.BLOCKED]: 'bg-red-50 text-danger border-red-200',
}

export default function StatusBadge({ status }) {
  const badgeStyle =
    STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200'

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-medium ${badgeStyle}`}
    >
      {status}
    </span>
  )
}
