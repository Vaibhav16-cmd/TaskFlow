import { ArrowUpDown, RotateCcw, Search, X } from 'lucide-react'
import {
  TASK_PRIORITY_LIST,
  TASK_STATUS_LIST,
} from '../../constants/taskConstants.js'
import { TASK_SORT_FIELDS } from '../../utils/taskQueryEngine.js'

const PRIORITY_LABELS = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
}

export default function TaskFilterBar({
  query,
  projects = [],
  eligibleAssignees = [],
  hasActiveFilters = false,
  onChangeField,
  onReset,
}) {
  return (
    <section
      aria-label="Task search, filters, and sorting"
      className="mb-4 bg-card rounded-xl border border-slate-200 p-4 space-y-3.5"
    >
      {/* Top Row: Search + Sort + Reset */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search task titles and descriptions"
            placeholder="Search by task title or description..."
            value={query.search}
            onChange={(e) => onChangeField('search', e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-9 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-primary"
          />
          {query.search && (
            <button
              type="button"
              onClick={() => onChangeField('search', '')}
              aria-label="Clear search query"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5">
            <ArrowUpDown
              className="h-3.5 w-3.5 text-slate-400 shrink-0"
              aria-hidden="true"
            />
            <label htmlFor="task-sort-by" className="sr-only">
              Sort tasks by
            </label>
            <select
              id="task-sort-by"
              value={query.sortBy}
              onChange={(e) => onChangeField('sortBy', e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus-visible:outline-2 focus-visible:outline-primary"
            >
              <option value={TASK_SORT_FIELDS.UPDATED_AT}>
                Sort: Last Updated
              </option>
              <option value={TASK_SORT_FIELDS.DUE_DATE}>Sort: Due Date</option>
              <option value={TASK_SORT_FIELDS.PRIORITY}>Sort: Priority</option>
            </select>

            <label htmlFor="task-sort-order" className="sr-only">
              Sort direction
            </label>
            <select
              id="task-sort-order"
              value={query.sortOrder}
              onChange={(e) => onChangeField('sortOrder', e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus-visible:outline-2 focus-visible:outline-primary"
            >
              <option value="desc">
                {query.sortBy === TASK_SORT_FIELDS.DUE_DATE
                  ? 'Latest first'
                  : query.sortBy === TASK_SORT_FIELDS.PRIORITY
                    ? 'Highest first'
                    : 'Newest first'}
              </option>
              <option value="asc">
                {query.sortBy === TASK_SORT_FIELDS.DUE_DATE
                  ? 'Earliest first'
                  : query.sortBy === TASK_SORT_FIELDS.PRIORITY
                    ? 'Lowest first'
                    : 'Oldest first'}
              </option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer focus-visible:outline-2 focus-visible:outline-primary"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>
      </div>

      {/* Bottom Row: Structured Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-1 border-t border-slate-100">
        <div>
          <label
            htmlFor="filter-project"
            className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
          >
            Project
          </label>
          <select
            id="filter-project"
            value={query.project}
            onChange={(e) => onChangeField('project', e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus-visible:outline-2 focus-visible:outline-primary"
          >
            <option value="all">All Projects</option>
            {projects.map((proj) => (
              <option key={proj._id} value={proj._id}>
                {proj.key} — {proj.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-status"
            className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
          >
            Status
          </label>
          <select
            id="filter-status"
            value={query.status}
            onChange={(e) => onChangeField('status', e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus-visible:outline-2 focus-visible:outline-primary"
          >
            <option value="all">All Statuses</option>
            {TASK_STATUS_LIST.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-assignee"
            className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
          >
            Assignee
          </label>
          <select
            id="filter-assignee"
            value={query.assignee}
            onChange={(e) => onChangeField('assignee', e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus-visible:outline-2 focus-visible:outline-primary"
          >
            <option value="all">All Assignees</option>
            <option value="unassigned">Unassigned</option>
            {eligibleAssignees.map((member) => (
              <option key={member._id} value={member._id}>
                {member.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-priority"
            className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
          >
            Priority
          </label>
          <select
            id="filter-priority"
            value={query.priority}
            onChange={(e) => onChangeField('priority', e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus-visible:outline-2 focus-visible:outline-primary"
          >
            <option value="all">All Priorities</option>
            {TASK_PRIORITY_LIST.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p] || p}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end">
          <label
            htmlFor="filter-overdue"
            className={`w-full inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer select-none transition-colors ${
              query.overdueOnly
                ? 'border-red-300 bg-red-50 text-danger'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <input
              id="filter-overdue"
              type="checkbox"
              checked={Boolean(query.overdueOnly)}
              onChange={(e) => onChangeField('overdueOnly', e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-primary focus:ring-primary"
            />
            <span>Overdue tasks only</span>
          </label>
        </div>
      </div>
    </section>
  )
}
