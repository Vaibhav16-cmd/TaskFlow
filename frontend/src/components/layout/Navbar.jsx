import { ChevronRight, FlaskConical, Menu, RotateCcw } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/useAuth.js'
import { mockStore } from '../../mocks/mockStore.js'

const resolveBreadcrumbs = (pathname) => {
  if (pathname === '/dashboard') {
    return [{ label: 'Dashboard' }]
  }
  if (pathname === '/projects') {
    return [{ label: 'Projects' }]
  }
  if (pathname.startsWith('/projects/')) {
    return [
      { label: 'Projects', to: '/projects' },
      { label: 'Project Details' },
    ]
  }
  if (pathname === '/tasks') {
    return [{ label: 'All Tasks' }]
  }
  if (pathname.startsWith('/tasks/')) {
    return [
      { label: 'All Tasks', to: '/tasks' },
      { label: 'Task Details' },
    ]
  }
  if (pathname === '/my-tasks') {
    return [{ label: 'My Tasks' }]
  }
  if (pathname === '/alerts') {
    return [{ label: 'Overdue Alerts' }]
  }
  if (pathname === '/archived-projects') {
    return [{ label: 'Archived Projects' }]
  }
  return [{ label: 'Workspace' }]
}

export default function Navbar({ onOpenMobileMenu }) {
  const { user, isMockMode } = useAuth()
  const location = useLocation()
  const breadcrumbs = resolveBreadcrumbs(location.pathname)

  const handleResetDemoData = () => {
    mockStore.resetToSeed()
    window.location.reload()
  }

  return (
    <header className="sticky top-0 z-30 h-16 bg-card border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-primary cursor-pointer"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 min-w-0">
          <span className="hidden sm:inline text-xs font-medium text-slate-400">
            TaskFlow
          </span>
          {breadcrumbs.map((crumb, index) => {
            const isLast = index === breadcrumbs.length - 1
            return (
              <span key={crumb.label} className="flex items-center gap-1.5 min-w-0">
                <ChevronRight
                  className={`h-3.5 w-3.5 shrink-0 text-slate-400 ${
                    index === 0 ? 'hidden sm:inline' : ''
                  }`}
                  aria-hidden="true"
                />
                {crumb.to && !isLast ? (
                  <Link
                    to={crumb.to}
                    className="text-sm font-medium text-slate-500 hover:text-slate-900 truncate"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span className="text-sm font-semibold text-slate-900 truncate">
                    {crumb.label}
                  </span>
                )}
              </span>
            )
          })}
        </nav>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {isMockMode && (
          <>
            <span
              title="Frontend demo mode using isolated mock services; real API authorization runs on Express in Day 2."
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-xs font-medium text-amber-800"
            >
              <FlaskConical className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Demo Mode (Mock Data)</span>
              <span className="sm:hidden">Demo</span>
            </span>

            <button
              type="button"
              onClick={handleResetDemoData}
              title="Restore initial demo seed data in localStorage"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-primary cursor-pointer"
            >
              <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Reset Demo</span>
            </button>
          </>
        )}

        <div className="hidden md:flex items-center gap-2 pl-2 border-l border-slate-200">
          <span className="text-xs font-medium text-slate-700">{user?.name}</span>
          <span className="rounded-md bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-primary">
            {user?.role}
          </span>
        </div>
      </div>
    </header>
  )
}
