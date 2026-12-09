import { ListTodo } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import EmptyState from '../components/common/EmptyState.jsx'
import LoadingSpinner from '../components/common/LoadingSpinner.jsx'
import PageHeader from '../components/common/PageHeader.jsx'
import PriorityBadge from '../components/common/PriorityBadge.jsx'
import StatusBadge from '../components/common/StatusBadge.jsx'
import { useAuth } from '../context/useAuth.js'
import { taskService } from '../services/taskService.js'

export default function AllTasksPage() {
  const { user } = useAuth()
  const [tasks, setTasks] = useState(null)

  useEffect(() => {
    let active = true
    taskService.getVisibleActiveTasks(user).then((data) => {
      if (active) setTasks(data)
    })
    return () => {
      active = false
    }
  }, [user])

  return (
    <div>
      <PageHeader
        title="All Tasks"
        description="Tasks across active projects visible to your role. Server-style filtering, sorting, pagination, bulk actions, and CSV export arrive in Phase 6."
      />

      {!tasks ? (
        <div className="py-12 flex justify-center">
          <LoadingSpinner label="Loading tasks..." />
        </div>
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={ListTodo}
          title="No active tasks"
          description="No active tasks are available across your visible projects."
        />
      ) : (
        <div className="space-y-4">
          <div className="bg-card rounded-xl border border-slate-200 divide-y divide-slate-100">
            {tasks.slice(0, 5).map((task) => (
              <Link
                key={task._id}
                to={`/tasks/${task._id}`}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-5 py-3.5 hover:bg-slate-50 transition-colors"
              >
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-primary mr-2">
                    {task.taskKey}
                  </span>
                  <span className="text-sm font-medium text-slate-900">
                    {task.title}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <PriorityBadge priority={task.priority} />
                  <StatusBadge status={task.status} />
                </div>
              </Link>
            ))}
          </div>

          <p className="text-xs text-slate-500">
            Showing preview of {Math.min(5, tasks.length)} of {tasks.length}{' '}
            visible active tasks. Full query filtering, pagination, bulk operations,
            and CSV export are scheduled for Phase 6.
          </p>
        </div>
      )}
    </div>
  )
}
