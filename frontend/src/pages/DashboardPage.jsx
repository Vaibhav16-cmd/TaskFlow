import { BarChart3 } from 'lucide-react'
import { useEffect, useState } from 'react'
import EmptyState from '../components/common/EmptyState.jsx'
import LoadingSpinner from '../components/common/LoadingSpinner.jsx'
import PageHeader from '../components/common/PageHeader.jsx'
import { useAuth } from '../context/useAuth.js'
import { alertService } from '../services/alertService.js'
import { projectService } from '../services/projectService.js'
import { taskService } from '../services/taskService.js'

export default function DashboardPage() {
  const { user } = useAuth()
  const [summary, setSummary] = useState(null)

  useEffect(() => {
    let active = true
    const load = async () => {
      const [projects, tasks, alerts] = await Promise.all([
        projectService.getActiveProjects(user),
        taskService.getVisibleActiveTasks(user),
        alertService.getOverdueAlerts(user),
      ])
      if (active) {
        setSummary({
          projectCount: projects.length,
          taskCount: tasks.length,
          activeAlertCount: alerts.activeCount,
        })
      }
    }
    load()
    return () => {
      active = false
    }
  }, [user])

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={`Signed in as ${user?.name} (${user?.role}). Full portfolio KPIs and Recharts analytics are scheduled for Phase 3.`}
      />

      {!summary ? (
        <div className="py-12 flex justify-center">
          <LoadingSpinner label="Loading workspace overview..." />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-card rounded-xl border border-slate-200 p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Visible Active Projects
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {summary.projectCount}
              </p>
            </div>
            <div className="bg-card rounded-xl border border-slate-200 p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Visible Active Tasks
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {summary.taskCount}
              </p>
            </div>
            <div className="bg-card rounded-xl border border-slate-200 p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Active Overdue Alerts
              </p>
              <p className="mt-2 text-2xl font-bold text-danger">
                {summary.activeAlertCount}
              </p>
            </div>
          </div>

          <EmptyState
            icon={BarChart3}
            title="Phase 3 — Dashboard Analytics Placeholder"
            description="Open, overdue, due-this-week, and completed-this-week KPIs along with status breakdown, assignee workload, and 8-week completion event charts will be implemented in Phase 3."
          />
        </div>
      )}
    </div>
  )
}
