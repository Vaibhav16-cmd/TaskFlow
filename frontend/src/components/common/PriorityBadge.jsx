import { TASK_PRIORITIES } from '../../constants/taskConstants.js'

const PRIORITY_CONFIG = {
  [TASK_PRIORITIES.LOW]: {
    label: 'Low',
    style: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  [TASK_PRIORITIES.MEDIUM]: {
    label: 'Medium',
    style: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  [TASK_PRIORITIES.HIGH]: {
    label: 'High',
    style: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  [TASK_PRIORITIES.URGENT]: {
    label: 'Urgent',
    style: 'bg-red-50 text-danger border-red-200',
  },
}

export default function PriorityBadge({ priority }) {
  const config = PRIORITY_CONFIG[priority] || {
    label: priority || 'Normal',
    style: 'bg-slate-100 text-slate-600 border-slate-200',
  }

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-medium ${config.style}`}
    >
      {config.label}
    </span>
  )
}
