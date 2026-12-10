import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  BellOff,
  Calendar,
  CheckCircle2,
  Clock,
  FolderKanban,
  ShieldCheck,
  UserCheck,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import AvatarGroup from '../components/common/AvatarGroup.jsx'
import Button from '../components/common/Button.jsx'
import EmptyState from '../components/common/EmptyState.jsx'
import LoadingSpinner from '../components/common/LoadingSpinner.jsx'
import PageHeader from '../components/common/PageHeader.jsx'
import PriorityBadge from '../components/common/PriorityBadge.jsx'
import StatusBadge from '../components/common/StatusBadge.jsx'
import { useAuth } from '../context/useAuth.js'
import { useToast } from '../context/useToast.js'
import { alertService } from '../services/alertService.js'
import { formatUtcDateWithYear } from '../utils/taskEventFormatter.js'

const VIEW_TABS = {
  ACTIVE: 'active',
  ASSIGNED_TO_ME: 'assigned',
  DISMISSED: 'dismissed',
  ALL: 'all',
}

export default function OverdueAlertsPage() {
  const { user, isManager } = useAuth()
  const toast = useToast()
  const outletContext = useOutletContext() || {}
  const refreshAlertCount = outletContext.refreshAlertCount

  const [alertData, setAlertData] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  const [activeTab, setActiveTab] = useState(VIEW_TABS.ACTIVE)
  const [dismissingTaskId, setDismissingTaskId] = useState('')

  const triggerReload = () => {
    setIsLoading(true)
    setErrorMessage('')
    setReloadTick((n) => n + 1)
  }

  useEffect(() => {
    if (!user) return undefined
    let isMounted = true

    alertService
      .getOverdueAlerts(user)
      .then((data) => {
        if (!isMounted) return
        setAlertData(data)
        setErrorMessage('')
        setIsLoading(false)
      })
      .catch((error) => {
        if (!isMounted) return
        setErrorMessage(
          error?.response?.data?.message ||
            error?.message ||
            'Unable to load overdue alerts.',
        )
        setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [user, reloadTick])

  const handleDismissAlert = async (task) => {
    if (!user || !task?.canDismiss) return
    setDismissingTaskId(task._id)
    try {
      await alertService.dismissAlert(task._id, user)
      const freshData = await alertService.getOverdueAlerts(user)
      setAlertData(freshData)

      if (typeof refreshAlertCount === 'function') {
        await refreshAlertCount()
      }

      toast.success(
        `Dismissed alert for ${task.taskKey}`,
        'This alert will stay dismissed unless the task due date is changed.',
      )
    } catch (error) {
      toast.error(
        'Could not dismiss alert',
        error?.response?.data?.message ||
          error?.message ||
          'Unable to dismiss overdue alert.',
      )
    } finally {
      setDismissingTaskId('')
    }
  }

  const activeCount = alertData?.activeCount ?? 0
  const assignedActiveCount = alertData?.assignedActiveCount ?? 0
  const dismissedCount = alertData?.dismissedCount ?? 0
  const totalOverdueCount = alertData?.totalOverdueCount ?? 0

  const displayedAlerts = useMemo(() => {
    const allAlerts = alertData?.alerts || []
    switch (activeTab) {
      case VIEW_TABS.ASSIGNED_TO_ME:
        return allAlerts.filter(
          (item) =>
            item.isAssignedToCurrentUser && !item.isDismissedByCurrentUser,
        )
      case VIEW_TABS.DISMISSED:
        return allAlerts.filter((item) => item.isDismissedByCurrentUser)
      case VIEW_TABS.ALL:
        return allAlerts
      case VIEW_TABS.ACTIVE:
      default:
        return allAlerts.filter((item) => !item.isDismissedByCurrentUser)
    }
  }, [alertData, activeTab])

  const tabItems = [
    {
      id: VIEW_TABS.ACTIVE,
      label: 'Active Alerts',
      count: activeCount,
    },
    {
      id: VIEW_TABS.ASSIGNED_TO_ME,
      label: 'Assigned to Me',
      count: assignedActiveCount,
    },
    {
      id: VIEW_TABS.DISMISSED,
      label: 'Dismissed by You',
      count: dismissedCount,
    },
    {
      id: VIEW_TABS.ALL,
      label: 'All Visible Overdue',
      count: totalOverdueCount,
    },
  ]

  const resolveEmptyCopy = () => {
    if (totalOverdueCount === 0) {
      return {
        icon: ShieldCheck,
        title: 'No overdue tasks',
        description:
          'Every unfinished task across your visible active projects is currently on schedule.',
      }
    }
    if (activeTab === VIEW_TABS.ASSIGNED_TO_ME) {
      return {
        icon: UserCheck,
        title: 'No active overdue alerts assigned to you',
        description:
          dismissedCount > 0
            ? 'You have no un-dismissed overdue alerts assigned to you. Switch to "Dismissed by You" to review previously dismissed items.'
            : 'None of the currently overdue tasks are assigned to you.',
      }
    }
    if (activeTab === VIEW_TABS.DISMISSED) {
      return {
        icon: BellOff,
        title: 'No dismissed alerts',
        description:
          'Alerts you dismiss on tasks assigned to you appear here and remain dismissed until the task is completed or its due date changes.',
      }
    }
    return {
      icon: ShieldCheck,
      title: 'All active alerts cleared',
      description:
        'You have dismissed every overdue alert currently visible to you. If a task due date changes and remains overdue, its alert will automatically reappear.',
    }
  }

  const emptyCopy = resolveEmptyCopy()

  return (
    <div className="min-w-0">
      <PageHeader
        title="Overdue Alerts"
        description={
          isManager
            ? 'Monitor unfinished tasks past their due date across active portfolio projects. You can dismiss alerts on tasks assigned to you; changing a due date automatically resets prior dismissals.'
            : 'Unfinished tasks past their due date across active projects you belong to. You can dismiss alerts on tasks assigned to you; changing a due date automatically resets prior dismissals.'
        }
        badge={
          !isLoading && !errorMessage ? (
            <span
              data-testid="active-alerts-header-badge"
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-semibold ${
                activeCount > 0
                  ? 'bg-red-50 border-red-200 text-danger'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {activeCount}{' '}
                {activeCount === 1 ? 'active alert' : 'active alerts'}
              </span>
            </span>
          ) : null
        }
      />

      {/* Filter Tabs */}
      {!isLoading && !errorMessage && (
        <div
          role="tablist"
          aria-label="Filter overdue alerts"
          className="mb-4 flex flex-wrap items-center gap-2"
        >
          {tabItems.map((tab) => {
            const isSelected = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-primary ${
                  isSelected
                    ? 'border-primary bg-primary text-white'
                    : 'border-slate-200 bg-card text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[11px] font-semibold ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {isLoading ? (
        <div className="bg-card rounded-xl border border-slate-200 py-20 flex justify-center">
          <LoadingSpinner label="Checking overdue alerts..." />
        </div>
      ) : errorMessage ? (
        <div
          role="alert"
          className="bg-card rounded-xl border border-red-200 p-6 sm:p-8 text-center max-w-xl mx-auto"
        >
          <div className="mx-auto mb-3 h-11 w-11 rounded-lg bg-red-50 text-danger flex items-center justify-center">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            Could not load overdue alerts
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">{errorMessage}</p>
          <div className="mt-5 flex justify-center">
            <Button variant="primary" onClick={triggerReload}>
              Try Again
            </Button>
          </div>
        </div>
      ) : displayedAlerts.length === 0 ? (
        <EmptyState
          icon={emptyCopy.icon}
          title={emptyCopy.title}
          description={emptyCopy.description}
        />
      ) : (
        <div className="space-y-3">
          {displayedAlerts.map((task) => {
            const isDismissing = dismissingTaskId === task._id

            return (
              <article
                key={task._id}
                data-testid={`alert-card-${task.taskKey}`}
                className={`bg-card rounded-xl border p-4 sm:p-5 transition-colors ${
                  task.isDismissedByCurrentUser
                    ? 'border-slate-200 bg-slate-50/50'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  {/* Left: Key, Title, Project, Due Date & Overdue Duration */}
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/tasks/${task._id}`}
                        className="text-xs font-bold text-primary hover:underline whitespace-nowrap"
                      >
                        {task.taskKey}
                      </Link>

                      {task.projectDetails && (
                        <Link
                          to={`/projects/${task.projectDetails._id}`}
                          className="inline-flex items-center gap-1 rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700 hover:border-primary hover:text-primary"
                        >
                          <FolderKanban
                            className="h-3 w-3 shrink-0 text-slate-500"
                            aria-hidden="true"
                          />
                          <span className="truncate max-w-52">
                            {task.projectDetails.key} —{' '}
                            {task.projectDetails.name}
                          </span>
                        </Link>
                      )}

                      <span className="inline-flex items-center gap-1 rounded-md bg-red-50 border border-red-200 px-2 py-0.5 text-xs font-semibold text-danger whitespace-nowrap">
                        <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{task.overdueDurationLabel}</span>
                      </span>

                      {task.isAssignedToCurrentUser && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-semibold text-primary whitespace-nowrap">
                          <UserCheck
                            className="h-3 w-3 shrink-0"
                            aria-hidden="true"
                          />
                          <span>Assigned to you</span>
                        </span>
                      )}
                    </div>

                    <div>
                      <Link
                        to={`/tasks/${task._id}`}
                        className="text-sm sm:text-base font-semibold text-slate-900 hover:text-primary focus-visible:outline-2 focus-visible:outline-primary rounded"
                      >
                        {task.title}
                      </Link>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600 pt-0.5">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                        <Calendar
                          className="h-3.5 w-3.5 text-danger shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          Due {formatUtcDateWithYear(task.dueDate)}
                        </span>
                      </span>

                      <div className="inline-flex items-center gap-2">
                        <StatusBadge status={task.status} />
                        <PriorityBadge priority={task.priority} />
                      </div>

                      <div className="inline-flex items-center gap-1.5">
                        <span className="text-slate-500">Assignees:</span>
                        <AvatarGroup
                          users={task.assigneeDetails || []}
                          max={3}
                          size="sm"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Right: Dismiss Control / Dismissal Status & View Task Navigation */}
                  <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100 shrink-0">
                    {task.canDismiss ? (
                      <Button
                        variant="secondary"
                        disabled={isDismissing}
                        data-testid={`dismiss-alert-${task.taskKey}`}
                        onClick={() => handleDismissAlert(task)}
                      >
                        <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {isDismissing ? 'Dismissing...' : 'Dismiss Alert'}
                        </span>
                      </Button>
                    ) : task.isDismissedByCurrentUser ? (
                      <span
                        data-testid={`dismissed-badge-${task.taskKey}`}
                        title="Changing this task's due date will clear dismissals and re-enable the alert if overdue."
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600"
                      >
                        <CheckCircle2
                          className="h-3.5 w-3.5 text-emerald-600 shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          Dismissed
                          {task.dismissedAt
                            ? ` (${formatUtcDateWithYear(task.dismissedAt)})`
                            : ''}
                        </span>
                      </span>
                    ) : (
                      <span
                        title="Only team members assigned to this task can dismiss its overdue alert."
                        className="inline-flex items-center rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-500"
                      >
                        Assignee-only dismissal
                      </span>
                    )}

                    <Link to={`/tasks/${task._id}`}>
                      <Button variant="ghost">
                        <span>View Task</span>
                        <ArrowUpRight
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      </Button>
                    </Link>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
