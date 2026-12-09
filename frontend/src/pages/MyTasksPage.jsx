import { CheckSquare } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import EmptyState from '../components/common/EmptyState.jsx'
import LoadingSpinner from '../components/common/LoadingSpinner.jsx'
import PageHeader from '../components/common/PageHeader.jsx'
import PriorityBadge from '../components/common/PriorityBadge.jsx'
import StatusBadge from '../components/common/StatusBadge.jsx'
import { useAuth } from '../context/useAuth.js'
import { taskService } from '../services/taskService.js'

export default function MyTasksPage() {
  const { user } = useAuth()
  const [myTasks, setMyTasks] = useState(null)

  useEffect(() => {
    let active = true
    taskService.getMyActiveTasks(user).then((data) => {
      if (active) setMyTasks(data)
    })
    return () => {
      active = false
    }
  }, [user])

  return (
    <div>
      <PageHeader
        title="My Tasks"
        description={`Tasks assigned to ${user?.name} across active projects. Full filtering and inline workflow controls arrive in Phase 6.`}
      />

      {!myTasks ? (
        <div className="py-12 flex justify-center">
          <LoadingSpinner label="Loading assigned tasks..." />
        </div>
      ) : myTasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No tasks assigned to you"
          description="Tasks assigned to you across active projects will appear here."
        />
      ) : (
        <div className="bg-card rounded-xl border border-slate-200 divide-y divide-slate-100">
          {myTasks.map((task) => (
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
      )}
    </div>
  )
}
