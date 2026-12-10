import { Calendar, CheckCircle2, Link2 } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { TASK_STATUSES } from '../../constants/taskConstants.js'
import { formatShortUtcDate, isPastDue } from '../../utils/dateUtils.js'
import AvatarGroup from '../common/AvatarGroup.jsx'
import EmptyState from '../common/EmptyState.jsx'
import PriorityBadge from '../common/PriorityBadge.jsx'
import StatusBadge from '../common/StatusBadge.jsx'

export default function TaskTable({
  tasks = [],
  showProjectColumn = true,
  selectable = false,
  selectedTaskIds = [],
  onToggleTask = null,
  onToggleAllPage = null,
  emptyIcon,
  emptyTitle = 'No tasks found',
  emptyDescription = 'Tasks will appear here once created.',
  emptyAction = null,
}) {
  const headerCheckboxRef = useRef(null)

  const selectedSet = new Set(selectedTaskIds)
  const pageTaskIds = tasks.map((t) => t._id)
  const allPageSelected =
    selectable &&
    pageTaskIds.length > 0 &&
    pageTaskIds.every((id) => selectedSet.has(id))
  const somePageSelected =
    selectable &&
    pageTaskIds.some((id) => selectedSet.has(id)) &&
    !allPageSelected

  useEffect(() => {
    if (headerCheckboxRef.current) {
      headerCheckboxRef.current.indeterminate = somePageSelected
    }
  }, [somePageSelected])

  if (tasks.length === 0) {
    return (
      <EmptyState
        icon={emptyIcon}
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    )
  }

  return (
    <div className="bg-card rounded-xl border border-slate-200 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              {selectable && (
                <th scope="col" className="w-11 pl-4 pr-2 py-3">
                  <input
                    ref={headerCheckboxRef}
                    type="checkbox"
                    aria-label="Select all tasks on current page"
                    checked={allPageSelected}
                    onChange={(e) => {
                      if (typeof onToggleAllPage === 'function') {
                        onToggleAllPage(pageTaskIds, e.target.checked)
                      }
                    }}
                    className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary cursor-pointer"
                  />
                </th>
              )}
              {showProjectColumn && (
                <th scope="col" className="px-5 py-3 whitespace-nowrap">
                  Project
                </th>
              )}
              <th scope="col" className="px-5 py-3 whitespace-nowrap">
                Key
              </th>
              <th scope="col" className="px-4 py-3">
                Task
              </th>
              <th scope="col" className="px-4 py-3 whitespace-nowrap">
                Status
              </th>
              <th scope="col" className="px-4 py-3 whitespace-nowrap">
                Priority
              </th>
              <th scope="col" className="px-4 py-3 whitespace-nowrap">
                Assignees
              </th>
              <th scope="col" className="px-5 py-3 whitespace-nowrap">
                Due Date
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 bg-card">
            {tasks.map((task) => {
              const isTaskOverdue =
                task.status !== TASK_STATUSES.DONE && isPastDue(task.dueDate)
              const blockers = task.blockerDetails || []
              const unfinishedBlockers = blockers.filter(
                (b) => b.status !== TASK_STATUSES.DONE,
              )
              const isRowSelected = selectable && selectedSet.has(task._id)

              return (
                <tr
                  key={task._id}
                  data-testid={`task-row-${task.taskKey}`}
                  className={`transition-colors ${
                    isRowSelected
                      ? 'bg-indigo-50/50 hover:bg-indigo-50/80'
                      : 'hover:bg-slate-50/80'
                  }`}
                >
                  {selectable && (
                    <td className="w-11 pl-4 pr-2 py-3.5 whitespace-nowrap">
                      <input
                        type="checkbox"
                        aria-label={`Select task ${task.taskKey}`}
                        checked={isRowSelected}
                        onChange={() => {
                          if (typeof onToggleTask === 'function') {
                            onToggleTask(task._id)
                          }
                        }}
                        className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary cursor-pointer"
                      />
                    </td>
                  )}

                  {showProjectColumn && (
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      {task.projectDetails ? (
                        <Link
                          to={`/projects/${task.projectDetails._id}`}
                          className="inline-flex items-center rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700 hover:border-primary hover:text-primary whitespace-nowrap"
                        >
                          {task.projectDetails.key}
                        </Link>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  )}

                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <Link
                      to={`/tasks/${task._id}`}
                      className="text-xs font-semibold text-primary hover:underline whitespace-nowrap"
                    >
                      {task.taskKey}
                    </Link>
                  </td>

                  <td className="px-4 py-3.5 min-w-56 max-w-md">
                    <Link
                      to={`/tasks/${task._id}`}
                      className="font-medium text-slate-900 hover:text-primary focus-visible:outline-2 focus-visible:outline-primary rounded block"
                    >
                      {task.title}
                    </Link>

                    {blockers.length > 0 && (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                        {unfinishedBlockers.length > 0 ? (
                          <span className="inline-flex items-center gap-1 text-amber-800 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5 font-medium">
                            <Link2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>
                              Waiting on{' '}
                              {unfinishedBlockers
                                .map((b) => b.taskKey)
                                .join(', ')}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <CheckCircle2
                              className="h-3 w-3 text-success shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              All {blockers.length}{' '}
                              {blockers.length === 1
                                ? 'dependency'
                                : 'dependencies'}{' '}
                              done
                            </span>
                          </span>
                        )}
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <StatusBadge status={task.status} />
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <PriorityBadge priority={task.priority} />
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <AvatarGroup
                      users={task.assigneeDetails || []}
                      max={3}
                      size="sm"
                    />
                  </td>

                  <td className="px-5 py-3.5 whitespace-nowrap text-xs">
                    {task.dueDate ? (
                      <span
                        className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${
                          isTaskOverdue ? 'text-danger' : 'text-slate-600'
                        }`}
                      >
                        <Calendar
                          className="h-3.5 w-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          {formatShortUtcDate(new Date(task.dueDate).getTime())}
                        </span>
                        {isTaskOverdue && (
                          <span className="rounded bg-red-50 border border-red-200 px-1.5 py-0.5 text-[10px] font-semibold text-danger">
                            Overdue
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-slate-400">No due date</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
