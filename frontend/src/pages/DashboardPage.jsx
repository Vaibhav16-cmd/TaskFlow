import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  FolderKanban,
  ListTodo,
  RefreshCw,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../components/common/Button.jsx'
import EmptyState from '../components/common/EmptyState.jsx'
import LoadingSpinner from '../components/common/LoadingSpinner.jsx'
import PageHeader from '../components/common/PageHeader.jsx'
import AssigneeWorkloadChart from '../components/dashboard/AssigneeWorkloadChart.jsx'
import KpiCard from '../components/dashboard/KpiCard.jsx'
import StatusBreakdownChart from '../components/dashboard/StatusBreakdownChart.jsx'
import WeeklyCompletionsChart from '../components/dashboard/WeeklyCompletionsChart.jsx'
import { useAuth } from '../context/useAuth.js'
import { dashboardService } from '../services/dashboardService.js'

export default function DashboardPage() {
  const { user, isManager } = useAuth()
  const [analytics, setAnalytics] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    if (!user) return undefined
    let isMounted = true

    dashboardService
      .getDashboardAnalytics(user)
      .then((data) => {
        if (isMounted) {
          setAnalytics(data)
          setErrorMessage('')
          setIsLoading(false)
        }
      })
      .catch((error) => {
        if (isMounted) {
          setErrorMessage(
            error?.response?.data?.message ||
              error?.message ||
              'Unable to load dashboard analytics.',
          )
          setIsLoading(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [user])

  const handleRetry = useCallback(async () => {
    if (!user) return
    setIsLoading(true)
    setErrorMessage('')
    try {
      const data = await dashboardService.getDashboardAnalytics(user)
      setAnalytics(data)
    } catch (error) {
      setErrorMessage(
        error?.response?.data?.message ||
          error?.message ||
          'Unable to load dashboard analytics.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [user])

  const projectCount = analytics?.meta?.visibleProjectCount ?? 0

  return (
    <div className="min-w-0">
      <PageHeader
        title="Dashboard"
        description={
          isManager
            ? 'Portfolio health, team workload, and completion throughput across all active projects (archived projects excluded).'
            : 'Task progress, team workload, and completion throughput across active projects you belong to.'
        }
        badge={
          analytics ? (
            <span className="inline-flex items-center rounded-md bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-semibold text-primary">
              {isManager ? 'Portfolio Scope' : 'Member Scope'}: {projectCount}{' '}
              active {projectCount === 1 ? 'project' : 'projects'}
            </span>
          ) : null
        }
        actions={
          <Button
            variant="secondary"
            onClick={handleRetry}
            disabled={isLoading}
            aria-label="Refresh dashboard metrics"
          >
            <RefreshCw
              className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </Button>
        }
      />

      {isLoading ? (
        <div className="bg-card rounded-xl border border-slate-200 py-20 flex justify-center">
          <LoadingSpinner label="Calculating workspace analytics..." />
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
            Could not load dashboard
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">{errorMessage}</p>
          <div className="mt-5 flex justify-center">
            <Button variant="primary" onClick={handleRetry}>
              Try Again
            </Button>
          </div>
        </div>
      ) : analytics ? (
        <div className="space-y-6 min-w-0">
          {/* Four Required Headline KPI Cards */}
          <section
            aria-label="Headline task metrics"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
          >
            <KpiCard
              testId="kpi-open-tasks"
              title="Open Tasks"
              value={analytics.kpis.openTasks}
              icon={ListTodo}
              tone="primary"
              subtitle="All tasks in Backlog, In Progress, In Review, or Blocked"
            />

            <KpiCard
              testId="kpi-overdue-tasks"
              title="Overdue Tasks"
              value={analytics.kpis.overdueTasks}
              icon={AlertTriangle}
              tone={analytics.kpis.overdueTasks > 0 ? 'danger' : 'neutral'}
              subtitle="Past due & unfinished (independent of alert dismissals)"
            />

            <KpiCard
              testId="kpi-due-this-week"
              title="Due This Week"
              value={analytics.kpis.dueThisWeek}
              icon={CalendarClock}
              tone="warning"
              subtitle={`Unfinished due ${analytics.meta.currentWeekRange}`}
            />

            <KpiCard
              testId="kpi-completed-this-week"
              title="Completed This Week"
              value={analytics.kpis.completedThisWeek}
              icon={CheckCircle2}
              tone="success"
              subtitle={`Completion events in ${analytics.meta.currentWeekRange}`}
            />
          </section>

          {analytics.meta.visibleProjectCount === 0 ? (
            <EmptyState
              icon={FolderKanban}
              title="No active projects in your workspace"
              description={
                isManager
                  ? 'Create or restore an active project to start tracking portfolio analytics and team workload.'
                  : 'You are not assigned to any active projects yet. Once a manager adds you to a project, its analytics will appear here.'
              }
              action={
                <Link to="/projects">
                  <Button variant="secondary">View Projects</Button>
                </Link>
              }
            />
          ) : (
            <>
              {/* Status Donut + Assignee Workload Horizontal Bar */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 min-w-0">
                <StatusBreakdownChart
                  data={analytics.statusBreakdown}
                  totalTasks={analytics.meta.totalVisibleTasks}
                />

                <AssigneeWorkloadChart data={analytics.assigneeWorkload} />
              </div>

              {/* 8-Week Historical Completion Events Chart */}
              <WeeklyCompletionsChart
                data={analytics.weeklyCompletions}
                totalCompletions={analytics.meta.totalEightWeekCompletions}
                weekConvention={analytics.meta.weekConvention}
              />
            </>
          )}
        </div>
      ) : null}
    </div>
  )
}
