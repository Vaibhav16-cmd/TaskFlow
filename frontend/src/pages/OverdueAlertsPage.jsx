import { AlertTriangle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import EmptyState from '../components/common/EmptyState.jsx'
import LoadingSpinner from '../components/common/LoadingSpinner.jsx'
import PageHeader from '../components/common/PageHeader.jsx'
import StatusBadge from '../components/common/StatusBadge.jsx'
import { useAuth } from '../context/useAuth.js'
import { alertService } from '../services/alertService.js'

export default function OverdueAlertsPage() {
  const { user } = useAuth()
  const [alertData, setAlertData] = useState(null)

  useEffect(() => {
    let active = true
    alertService.getOverdueAlerts(user).then((data) => {
      if (active) setAlertData(data)
    })
    return () => {
      active = false
    }
  }, [user])

  return (
    <div>
      <PageHeader
        title="Overdue Alerts"
        description="Unfinished tasks past their due date across active projects visible to you. Assignee-only alert dismissal and due-date reset controls arrive in Phase 7."
      />

      {!alertData ? (
        <div className="py-12 flex justify-center">
          <LoadingSpinner label="Checking overdue tasks..." />
        </div>
      ) : alertData.alerts.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="No overdue tasks"
          description="All tasks across your visible active projects are on schedule."
        />
      ) : (
        <div className="space-y-4">
          <div className="bg-card rounded-xl border border-slate-200 divide-y divide-slate-100">
            {alertData.alerts.map((task) => (
              <Link
                key={task._id}
                to={`/tasks/${task._id}`}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-5 py-3.5 hover:bg-slate-50 transition-colors"
              >
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-danger mr-2">
                    {task.taskKey}
                  </span>
                  <span className="text-sm font-medium text-slate-900">
                    {task.title}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {task.isDismissedByCurrentUser ? (
                    <span className="rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600">
                      Dismissed by you
                    </span>
                  ) : (
                    <span className="rounded-md bg-red-50 border border-red-200 px-2 py-0.5 text-xs font-medium text-danger">
                      Active Alert
                    </span>
                  )}
                  <StatusBadge status={task.status} />
                </div>
              </Link>
            ))}
          </div>

          <p className="text-xs text-slate-500">
            Active alert badge count: <strong>{alertData.activeCount}</strong>{' '}
            (out of {alertData.totalOverdueCount} visible overdue tasks across
            active projects).
          </p>
        </div>
      )}
    </div>
  )
}
