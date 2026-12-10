import { CheckSquare, Layers, X } from 'lucide-react'
import { useState } from 'react'
import { TASK_STATUSES } from '../../constants/taskConstants.js'
import Button from '../common/Button.jsx'

export default function BulkActionBar({
  selectedCount = 0,
  eligibleAssignees = [],
  isSubmitting = false,
  onApply,
  onClearSelection,
}) {
  const [action, setAction] = useState('status')
  const [targetStatus, setTargetStatus] = useState(TASK_STATUSES.IN_PROGRESS)
  const [assigneeMode, setAssigneeMode] = useState('add')
  const [selectedUserIds, setSelectedUserIds] = useState([])
  const [dueDateMode, setDueDateMode] = useState('set')
  const [dueDateValue, setDueDateValue] = useState('')

  if (selectedCount === 0) return null

  const toggleUser = (userId) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId],
    )
  }

  const isApplyDisabled =
    isSubmitting ||
    (action === 'assignees' &&
      (assigneeMode === 'add' || assigneeMode === 'remove') &&
      selectedUserIds.length === 0) ||
    (action === 'dueDate' && dueDateMode === 'set' && !dueDateValue)

  const handleSubmit = (event) => {
    event.preventDefault()
    if (isApplyDisabled) return

    if (action === 'status') {
      onApply({
        action: 'status',
        status: targetStatus,
      })
    } else if (action === 'assignees') {
      onApply({
        action: 'assignees',
        mode: assigneeMode,
        userIds: selectedUserIds,
      })
    } else if (action === 'dueDate') {
      onApply({
        action: 'dueDate',
        dueDate: dueDateMode === 'clear' ? null : dueDateValue,
      })
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="bulk-action-toolbar"
      className="mb-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-2.5 py-1 text-xs font-semibold text-white">
            <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {selectedCount} {selectedCount === 1 ? 'task' : 'tasks'} selected
            </span>
          </span>
          <span className="text-xs text-slate-600 hidden sm:inline">
            Each task is validated independently (partial success supported).
          </span>
        </div>

        <button
          type="button"
          onClick={onClearSelection}
          disabled={isSubmitting}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer disabled:opacity-50"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Clear selection</span>
        </button>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center gap-3 pt-2 border-t border-indigo-200/70">
        <div className="flex flex-wrap items-center gap-2.5">
          <label
            htmlFor="bulk-action-type"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700"
          >
            <Layers className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>Bulk Action:</span>
          </label>
          <select
            id="bulk-action-type"
            value={action}
            onChange={(e) => setAction(e.target.value)}
            disabled={isSubmitting}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus-visible:outline-2 focus-visible:outline-primary"
          >
            <option value="status">Change Status</option>
            <option value="assignees">Change Assignees</option>
            <option value="dueDate">Change Due Date</option>
          </select>
        </div>

        {/* Dynamic parameters by action */}
        <div className="flex-1 min-w-0">
          {action === 'status' && (
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="bulk-target-status" className="sr-only">
                Target status
              </label>
              <select
                id="bulk-target-status"
                value={targetStatus}
                onChange={(e) => setTargetStatus(e.target.value)}
                disabled={isSubmitting}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus-visible:outline-2 focus-visible:outline-primary"
              >
                <option value={TASK_STATUSES.IN_PROGRESS}>
                  In Progress (Start / Reopen)
                </option>
                <option value={TASK_STATUSES.IN_REVIEW}>
                  In Review (Submit for Review)
                </option>
                <option value={TASK_STATUSES.BLOCKED}>
                  Blocked (Mark Blocked)
                </option>
                <option value="UNBLOCK">
                  Unblock (Restore Exact Previous Status)
                </option>
                <option value={TASK_STATUSES.DONE}>Done (Complete)</option>
                <option value={TASK_STATUSES.BACKLOG}>Backlog</option>
              </select>
            </div>
          )}

          {action === 'assignees' && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <label htmlFor="bulk-assignee-mode" className="sr-only">
                Assignee operation mode
              </label>
              <select
                id="bulk-assignee-mode"
                value={assigneeMode}
                onChange={(e) => setAssigneeMode(e.target.value)}
                disabled={isSubmitting}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus-visible:outline-2 focus-visible:outline-primary shrink-0"
              >
                <option value="add">Add Assignees</option>
                <option value="remove">Remove Assignees</option>
                <option value="replace">Replace Assignees</option>
              </select>

              <div
                role="group"
                aria-label="Select team members for bulk assignee update"
                className="flex flex-wrap items-center gap-1.5"
              >
                {eligibleAssignees.map((member) => {
                  const checked = selectedUserIds.includes(member._id)
                  return (
                    <label
                      key={member._id}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer select-none transition-colors ${
                        checked
                          ? 'border-primary bg-primary text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleUser(member._id)}
                        disabled={isSubmitting}
                        className="sr-only"
                      />
                      <span>{member.name}</span>
                    </label>
                  )
                })}
                {assigneeMode === 'replace' && selectedUserIds.length === 0 && (
                  <span className="text-[11px] text-slate-600 italic">
                    (No members selected — will clear all assignees)
                  </span>
                )}
              </div>
            </div>
          )}

          {action === 'dueDate' && (
            <div className="flex flex-wrap items-center gap-2.5">
              <label htmlFor="bulk-duedate-mode" className="sr-only">
                Due date update mode
              </label>
              <select
                id="bulk-duedate-mode"
                value={dueDateMode}
                onChange={(e) => setDueDateMode(e.target.value)}
                disabled={isSubmitting}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus-visible:outline-2 focus-visible:outline-primary"
              >
                <option value="set">Set Due Date</option>
                <option value="clear">Clear Due Date</option>
              </select>

              {dueDateMode === 'set' && (
                <input
                  type="date"
                  aria-label="New due date for selected tasks"
                  value={dueDateValue}
                  onChange={(e) => setDueDateValue(e.target.value)}
                  disabled={isSubmitting}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus-visible:outline-2 focus-visible:outline-primary"
                />
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end shrink-0">
          <Button
            type="submit"
            variant="primary"
            disabled={isApplyDisabled}
          >
            {isSubmitting
              ? 'Applying...'
              : `Apply to ${selectedCount} ${
                  selectedCount === 1 ? 'Task' : 'Tasks'
                }`}
          </Button>
        </div>
      </div>
    </form>
  )
}
