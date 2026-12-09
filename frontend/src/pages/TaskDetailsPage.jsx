import { ArrowLeft, ListTodo } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Button from '../components/common/Button.jsx'
import EmptyState from '../components/common/EmptyState.jsx'
import LoadingSpinner from '../components/common/LoadingSpinner.jsx'
import PageHeader from '../components/common/PageHeader.jsx'
import PriorityBadge from '../components/common/PriorityBadge.jsx'
import StatusBadge from '../components/common/StatusBadge.jsx'
import { useAuth } from '../context/useAuth.js'
import { taskService } from '../services/taskService.js'

export default function TaskDetailsPage() {
  const { taskId } = useParams()
  const { user } = useAuth()
  const [task, setTask] = useState(undefined)

  useEffect(() => {
    let active = true
    taskService.getTaskById(taskId, user).then((data) => {
      if (active) setTask(data)
    })
    return () => {
      active = false
    }
  }, [taskId, user])

  if (task === undefined) {
    return (
      <div className="py-12 flex justify-center">
        <LoadingSpinner label="Loading task details..." />
      </div>
    )
  }

  if (!task) {
    return (
      <EmptyState
        icon={ListTodo}
        title="Task not found or unavailable"
        description="This task does not exist or belongs to a project outside your access."
        action={
          <Link to="/tasks">
            <Button variant="secondary">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to All Tasks
            </Button>
          </Link>
        }
      />
    )
  }

  return (
    <div>
      <PageHeader
        title={`${task.taskKey} — ${task.title}`}
        description={task.description}
        badge={
          <div className="flex items-center gap-2">
            <StatusBadge status={task.status} />
            <PriorityBadge priority={task.priority} />
          </div>
        }
      />

      <EmptyState
        icon={ListTodo}
        title="Phase 5 — Task Lifecycle & Immutable Timeline Placeholder"
        description="Legal status transitions, blocking task checks, assignee editing, and the append-only audit and comment timeline will be implemented in Phase 5."
      />
    </div>
  )
}
