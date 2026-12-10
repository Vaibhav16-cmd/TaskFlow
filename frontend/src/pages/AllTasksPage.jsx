import { AlertCircle, ListTodo, Plus } from 'lucide-react'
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

export default function AllTasksPage() {
  const { user, isManager } = useAuth()
  const toast = useToast()
  const outletContext = useOutletContext() || {}
  const refreshAlertCount = outletContext.refreshAlertCount

  const [tasks, setTasks] = useState([])
  const [hasAccessibleProjects, setHasAccessibleProjects] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [isCreateOpen, setIsCreateOpen] = useState(false)

  const loadTasks = useCallback(async () => {
    if (!user) return
    setIsLoading(true)
    setErrorMessage('')
    try {
      const [taskList, projectList] = await Promise.all([
        taskService.getVisibleActiveTasks(user),
        projectService.getActiveProjects(user),
      ])
      setTasks(taskList)
      setHasAccessibleProjects(projectList.length > 0)
    } catch (error) {
      setErrorMessage(
        error?.response?.data?.message ||
          error?.message ||
          'Unable to load tasks.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (!user) return undefined
    let isMounted = true

    Promise.all([
      taskService.getVisibleActiveTasks(user),
      projectService.getActiveProjects(user),
    ])
      .then(([taskList, projectList]) => {
        if (!isMounted) return
        setTasks(taskList)
        setHasAccessibleProjects(projectList.length > 0)
        setErrorMessage('')
        setIsLoading(false)
      })
      .catch((error) => {
        if (!isMounted) return
        setErrorMessage(
          error?.response?.data?.message ||
            error?.message ||
            'Unable to load tasks.',
        )
        setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [user])

  const handleTaskCreated = async (createdTask) => {
    setIsCreateOpen(false)
    await loadTasks()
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
        title="All Tasks"
        description={
          isManager
            ? 'All active tasks across active portfolio projects. Server-driven filtering, sorting, pagination, bulk actions, and CSV export arrive in Phase 6.'
            : 'Active tasks across projects you belong to. Server-driven filtering, sorting, pagination, bulk actions, and CSV export arrive in Phase 6.'
        }
        badge={
          !isLoading && !errorMessage ? (
            <span className="inline-flex items-center rounded-md bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-semibold text-primary">
              {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'}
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
          <LoadingSpinner label="Loading tasks..." />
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
            Could not load tasks
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">{errorMessage}</p>
          <div className="mt-5 flex justify-center">
            <Button variant="primary" onClick={loadTasks}>
              Try Again
            </Button>
          </div>
        </div>
      ) : (
        <TaskTable
          tasks={tasks}
          showProjectColumn={true}
          emptyIcon={ListTodo}
          emptyTitle="No active tasks"
          emptyDescription={
            hasAccessibleProjects
              ? 'No active tasks exist across your visible projects yet.'
              : 'You do not belong to any active projects yet.'
          }
          emptyAction={
            hasAccessibleProjects ? (
              <Button variant="primary" onClick={() => setIsCreateOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create Task</span>
              </Button>
            ) : null
          }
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
