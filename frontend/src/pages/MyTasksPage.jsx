import { AlertCircle, CheckSquare, Plus } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import Button from '../components/common/Button.jsx'
import LoadingSpinner from '../components/common/LoadingSpinner.jsx'
import PageHeader from '../components/common/PageHeader.jsx'
import TaskFormModal from '../components/tasks/TaskFormModal.jsx'
import TaskTable from '../components/tasks/TaskTable.jsx'
import { useAuth } from '../context/useAuth.js'
import { useToast } from '../context/useToast.js'
import { projectService } from '../services/projectService.js'
import { taskService } from '../services/taskService.js'

export default function MyTasksPage() {
  const { user } = useAuth()
  const toast = useToast()
  const outletContext = useOutletContext() || {}
  const refreshAlertCount = outletContext.refreshAlertCount

  const [myTasks, setMyTasks] = useState([])
  const [hasAccessibleProjects, setHasAccessibleProjects] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [isCreateOpen, setIsCreateOpen] = useState(false)

  const loadMyTasks = useCallback(async () => {
    if (!user) return
    setIsLoading(true)
    setErrorMessage('')
    try {
      const [tasks, projects] = await Promise.all([
        taskService.getMyActiveTasks(user),
        projectService.getActiveProjects(user),
      ])
      setMyTasks(tasks)
      setHasAccessibleProjects(projects.length > 0)
    } catch (error) {
      setErrorMessage(
        error?.response?.data?.message ||
          error?.message ||
          'Unable to load assigned tasks.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (!user) return undefined
    let isMounted = true

    Promise.all([
      taskService.getMyActiveTasks(user),
      projectService.getActiveProjects(user),
    ])
      .then(([tasks, projects]) => {
        if (!isMounted) return
        setMyTasks(tasks)
        setHasAccessibleProjects(projects.length > 0)
        setErrorMessage('')
        setIsLoading(false)
      })
      .catch((error) => {
        if (!isMounted) return
        setErrorMessage(
          error?.response?.data?.message ||
            error?.message ||
            'Unable to load assigned tasks.',
        )
        setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [user])

  const handleTaskCreated = async (createdTask) => {
    setIsCreateOpen(false)
    await loadMyTasks()
    if (typeof refreshAlertCount === 'function') {
      await refreshAlertCount()
    }
    toast.success(
      `Created ${createdTask.taskKey}`,
      `${createdTask.title} added in Backlog.`,
    )
  }

  return (
    <div className="min-w-0">
      <PageHeader
        title="My Tasks"
        description={`Tasks assigned to ${user?.name} across active projects you belong to (archived projects and deleted tasks excluded).`}
        badge={
          !isLoading && !errorMessage ? (
            <span className="inline-flex items-center rounded-md bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-semibold text-primary">
              {myTasks.length} assigned
            </span>
          ) : null
        }
        actions={
          hasAccessibleProjects ? (
            <Button variant="primary" onClick={() => setIsCreateOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create Task</span>
            </Button>
          ) : null
        }
      />

      {isLoading ? (
        <div className="bg-card rounded-xl border border-slate-200 py-20 flex justify-center">
          <LoadingSpinner label="Loading assigned tasks..." />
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
            Could not load assigned tasks
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">{errorMessage}</p>
          <div className="mt-5 flex justify-center">
            <Button variant="primary" onClick={loadMyTasks}>
              Try Again
            </Button>
          </div>
        </div>
      ) : (
        <TaskTable
          tasks={myTasks}
          showProjectColumn={true}
          emptyIcon={CheckSquare}
          emptyTitle="No tasks assigned to you"
          emptyDescription="Tasks assigned to you across active projects will appear here."
        />
      )}

      {isCreateOpen && hasAccessibleProjects && (
        <TaskFormModal
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          mode="create"
          currentUser={user}
          onSaved={handleTaskCreated}
        />
      )}
    </div>
  )
}
