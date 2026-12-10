import { AlertTriangle, ArrowRight, Ban, Lock, RotateCcw } from 'lucide-react'
import { TASK_STATUSES } from '../../constants/taskConstants.js'
import StatusBadge from '../common/StatusBadge.jsx'

export default function TaskStatusControls({
  task,
  isReadOnly = false,
  isTransitioning = false,
  onTransition,
}) {
  if (!task) return null

  const legalTransitions = task.legalTransitions || []
  const blockedTransition = legalTransitions.find(
    (opt) => opt.disabled && opt.disabledReason,
  )

  const getButtonClasses = (targetStatus, disabled) => {
    if (disabled) {
      return 'border border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
    }
    if (targetStatus === TASK_STATUSES.DONE) {
      return 'bg-success text-white hover:opacity-90 focus-visible:outline-success cursor-pointer'
    }
    if (targetStatus === TASK_STATUSES.BLOCKED) {
      return 'border border-red-200 bg-red-50 text-danger hover:bg-red-100 focus-visible:outline-danger cursor-pointer'
    }
    return 'bg-primary text-white hover:bg-primary-hover focus-visible:outline-primary cursor-pointer'
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Current Status:
          </span>
          <StatusBadge status={task.status} />
          {task.status === TASK_STATUSES.BLOCKED && task.blockedFromStatus && (
            <span className="text-xs text-slate-500">
              (blocked from <strong>{task.blockedFromStatus}</strong>)
            </span>
          )}
        </div>

        {isReadOnly ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Lifecycle read-only
          </span>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {legalTransitions.map((option) => {
              const isDisabled = isTransitioning || option.disabled
              const isReopen =
                task.status === TASK_STATUSES.DONE &&
                option.targetStatus === TASK_STATUSES.IN_PROGRESS
              const isMarkBlocked =
                option.targetStatus === TASK_STATUSES.BLOCKED

              return (
                <button
                  key={option.targetStatus}
                  type="button"
                  disabled={isDisabled}
                  title={option.disabledReason || option.actionLabel}
                  onClick={() => onTransition(option.targetStatus)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60 ${getButtonClasses(
                    option.targetStatus,
                    option.disabled,
                  )}`}
                >
                  {isReopen ? (
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : isMarkBlocked ? (
                    <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{option.actionLabel}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {!isReadOnly && blockedTransition?.disabledReason && (
        <div
          role="note"
          className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
        >
          <AlertTriangle
            className="h-4 w-4 text-amber-700 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <span>{blockedTransition.disabledReason}</span>
        </div>
      )}
    </div>
  )
}
