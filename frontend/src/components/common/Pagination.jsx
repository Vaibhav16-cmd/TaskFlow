import { ChevronLeft, ChevronRight } from 'lucide-react'
import { TASK_PAGE_SIZE_OPTIONS } from '../../utils/taskQueryEngine.js'

export default function Pagination({
  pagination,
  onPageChange,
  onLimitChange,
  itemLabel = 'matching tasks',
}) {
  if (!pagination) return null

  const {
    totalItems = 0,
    page = 1,
    limit = 8,
    totalPages = 1,
    hasPrevPage = false,
    hasNextPage = false,
  } = pagination

  const startItem = totalItems === 0 ? 0 : (page - 1) * limit + 1
  const endItem = totalItems === 0 ? 0 : Math.min(page * limit, totalItems)

  // Build compact page number list (up to 7 visible slots)
  const pageNumbers = []
  for (let p = 1; p <= totalPages; p += 1) {
    if (
      p === 1 ||
      p === totalPages ||
      (p >= page - 1 && p <= page + 1)
    ) {
      pageNumbers.push(p)
    } else if (pageNumbers[pageNumbers.length - 1] !== '...') {
      pageNumbers.push('...')
    }
  }

  return (
    <div
      data-testid="task-pagination"
      className="mt-4 bg-card rounded-xl border border-slate-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
    >
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
        <span>
          Showing{' '}
          <strong className="font-semibold text-slate-900">{startItem}</strong>
          {' – '}
          <strong className="font-semibold text-slate-900">{endItem}</strong> of{' '}
          <strong className="font-semibold text-slate-900">{totalItems}</strong>{' '}
          {itemLabel}
        </span>

        {typeof onLimitChange === 'function' && (
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <span>Rows:</span>
            <select
              aria-label="Rows per page"
              value={limit}
              onChange={(e) => onLimitChange(Number(e.target.value))}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus-visible:outline-2 focus-visible:outline-primary"
            >
              {TASK_PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size} / page
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <nav
        aria-label="Pagination"
        className="flex items-center justify-end gap-1"
      >
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={!hasPrevPage}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-2 focus-visible:outline-primary"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Prev</span>
        </button>

        {pageNumbers.map((entry, idx) =>
          entry === '...' ? (
            <span
              key={`ellipsis-${idx}`}
              className="px-2 py-1 text-xs text-slate-400 select-none"
            >
              …
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              onClick={() => onPageChange(entry)}
              aria-current={entry === page ? 'page' : undefined}
              className={`min-w-8 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-primary ${
                entry === page
                  ? 'bg-primary text-white border border-primary'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {entry}
            </button>
          ),
        )}

        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={!hasNextPage}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-2 focus-visible:outline-primary"
        >
          <span>Next</span>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </nav>
    </div>
  )
}
