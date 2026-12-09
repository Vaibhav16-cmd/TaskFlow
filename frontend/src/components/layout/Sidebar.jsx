import {
  AlertTriangle,
  Archive,
  CheckSquare,
  FolderKanban,
  Layers,
  LayoutDashboard,
  ListTodo,
  LogOut,
  X,
} from 'lucide-react'
import { useEffect } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { APP_CONFIG } from '../../constants/appConfig.js'
import { useAuth } from '../../context/useAuth.js'

const getInitials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'TF'

export default function Sidebar({
  isOpen,
  onClose,
  overdueAlertCount = 0,
}) {
  const { user, isManager, logout } = useAuth()
  const location = useLocation()

  // Close mobile drawer automatically on route change
  useEffect(() => {
    onClose()
  }, [location.pathname, onClose])

  // Close mobile drawer on Escape key
  useEffect(() => {
    if (!isOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  const navItems = [
    {
      label: 'Dashboard',
      to: '/dashboard',
      icon: LayoutDashboard,
    },
    {
      label: 'Projects',
      to: '/projects',
      icon: FolderKanban,
    },
    {
      label: 'All Tasks',
      to: '/tasks',
      icon: ListTodo,
    },
    {
      label: 'My Tasks',
      to: '/my-tasks',
      icon: CheckSquare,
    },
    {
      label: 'Alerts',
      to: '/alerts',
      icon: AlertTriangle,
      badgeCount: overdueAlertCount,
    },
    ...(isManager
      ? [
          {
            label: 'Archived Projects',
            to: '/archived-projects',
            icon: Archive,
          },
        ]
      : []),
  ]

  const sidebarContent = (
    <div className="flex h-full flex-col bg-sidebar text-slate-200 w-64 select-none">
      {/* Brand Header */}
      <div className="flex h-16 items-center justify-between px-5 border-b border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center shrink-0">
            <Layers className="h-4 w-4 text-white" aria-hidden="true" />
          </div>
          <div>
            <span className="block text-base font-semibold tracking-tight text-white leading-none">
              {APP_CONFIG.name}
            </span>
            <span className="block text-[11px] text-slate-400 mt-1 leading-none">
              {APP_CONFIG.tagline}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-primary cursor-pointer"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav
        aria-label="Primary navigation"
        className="flex-1 overflow-y-auto px-3 py-4 space-y-1"
      >
        {navItems.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
                  isActive
                    ? 'bg-primary text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex items-center gap-3">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? 'text-white' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </span>

                  {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                    <span
                      aria-label={`${item.badgeCount} overdue alerts`}
                      className={`ml-2 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-semibold ${
                        isActive
                          ? 'bg-white text-primary'
                          : 'bg-danger text-white'
                      }`}
                    >
                      {item.badgeCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          )
        })}
      </nav>

      {/* Current User & Logout Footer */}
      <div className="border-t border-slate-800 p-4 space-y-3">
        <div className="flex items-center gap-3">
          <div
            style={{ backgroundColor: user?.avatarColor || '#4F46E5' }}
            className="h-9 w-9 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0"
            aria-hidden="true"
          >
            {getInitials(user?.name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">
              {user?.name || 'Authenticated User'}
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
              <span className="inline-block rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-slate-300 border border-slate-700">
                {user?.role}
              </span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/70 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-primary cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          Sign Out
        </button>
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop Static Sidebar */}
      <aside className="hidden lg:flex lg:shrink-0">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation drawer"
        >
          <div
            className="fixed inset-0 bg-slate-900/60"
            aria-hidden="true"
            onClick={onClose}
          />
          <div className="relative z-10 flex h-full max-w-full">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  )
}
