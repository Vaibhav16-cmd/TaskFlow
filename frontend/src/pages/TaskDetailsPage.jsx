import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Link2,
  ListTodo,
  Pencil,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  Link,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router-dom'
import Button from '../components/common/Button.jsx'
import ConfirmDialog from '../components/common/ConfirmDialog.jsx'
import EmptyState from '../components/common/EmptyState.jsx'
import LoadingSpinner from '../components/common/LoadingSpinner.jsx'
import PriorityBadge from '../components/common/PriorityBadge.jsx'
import StatusBadge from '../components/common/StatusBadge.jsx'
import TaskFormModal from '../components/tasks/TaskFormModal.jsx'
import TaskStatusControls from '../components/tasks/TaskStatusControls.jsx'
import TaskTimeline from '../components/tasks/TaskTimeline.jsx'
import { TASK_STATUSES } from '../constants/taskConstants.js'
import { useAuth } from '../context/useAuth.js'
import { useToast } from '../context/useToast.js'
import { taskService } from '../services/taskService.js'
import { isPastDue } from '../utils/dateUtils.js'
import {
  formatUtcDateWithYear,
  formatUtcTimestamp,
} from '../utils/taskEventFormatter.js'
import { getUserInitials } from '../utils/userUtils.js'

export default function TaskDetailsPage() {
  const { taskId } = useParams()
  const navigate = useNavigate()
  const { user, isManager } = useAuth()
  const toast = useToast()
  const outletContext = useOutletContext() || {}
  const refreshAlertCount = outletContext.refreshAlertCount

  const [task, setTask] = useState(null)
  const [events, setEvents] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [accessDenied, setAccessDenied] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false)
  const [isTransitioning, setIsTransitioning] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)

  const reloadTaskData = useCallback(async () => {
    if (!user || !taskId) return
    setIsLoading(true)
    setAccessDenied(false)
    setErrorMessage('')

    try {
      const loadedTask = await taskService.getTaskById(taskId, user)
      if (!loadedTask) {
        setTask(null)
        setEvents([])
        return
      }
      const loadedEvents = await taskService.getTaskEvents(taskId, user)
      setTask(loadedTask)
      setEvents(loadedEvents)
    } catch (error) {
      if (error?.status === 403 || error?.response?.status === 403) {
        setAccessDenied(true)
        setTask(null)
        setEvents([])
      } else {
        setErrorMessage(
          error?.response?.data?.message ||
            error?.message ||
            'Unable to load task details.',
        )
      }
    } finally {
      setIsLoading(false)
    }
  }, [taskId, user])

  useEffect(() => {
    if (!user || !taskId) return undefined
    let isMounted = true

    const fetchInitial = async () => {
      setIsLoading(true)
      try {
        const loadedTask = await taskService.getTaskById(taskId, user)
        if (!isMounted) return

        if (!loadedTask) {
          setTask(null)
          setEvents([])
          setAccessDenied(false)
          setErrorMessage('')
          setIsLoading(false)
          return
        }

        const loadedEvents = await taskService.getTaskEvents(taskId, user)
        if (!isMounted) return

        setTask(loadedTask)
        setEvents(loadedEvents)
        setAccessDenied(false)
        setErrorMessage('')
        setIsLoading(false)
      } catch (error) {
        if (!isMounted) return
        if (error?.status === 403 || error?.response?.status === 403) {
          setAccessDenied(true)
          setTask(null)
          setEvents([])
        } else {
          setErrorMessage(
            error?.response?.data?.message ||
              error?.message ||
              'Unable to load task details.',
          )
        }
        setIsLoading(false)
      }
    }

    fetchInitial()
    return () => {
      isMounted = false
    }
  }, [taskId, user])

  const syncAfterMutation = async (updatedTask) => {
    setTask(updatedTask)
    const updatedEvents = await taskService.getTaskEvents(updatedTask._id, user)
    setEvents(updatedEvents)
    if (typeof refreshAlertCount === 'function') {
      await refreshAlertCount()
    }
  }

  const handleStatusTransition = async (targetStatus) => {
    if (!task) return
    setIsTransitioning(true)
    try {
      const updated = await taskService.transitionTaskStatus(
        task._id,
        targetStatus,
        user,
      )
      await syncAfterMutation(updated)
      toast.success(
        `Status updated to ${updated.status}`,
        `${updated.taskKey} moved from ${task.status} to ${updated.status}.`,
      )
    } catch (error) {
      toast.error(
        'Status transition blocked',
        error?.response?.data?.message || error?.message,
      )
    } finally {
      setIsTransitioning(false)
    }
  }

  const handleTaskEdited = async (updatedTask) => {
    setIsEditOpen(false)
    await syncAfterMutation(updatedTask)
    toast.success(
      'Task updated',
      `Saved changes to ${updatedTask.taskKey}.`,
    )
  }

  const handleAddComment = async (commentBody) => {
    const result = await taskService.addTaskComment(task._id, commentBody, user)
    setTask(result.task)
    setEvents((prev) => [...prev, result.event])
    toast.success('Comment posted', `Added to ${task.taskKey} timeline.`)
  }

  const handleConfirmDelete = async () => {
    if (!task) return
    setIsDeleting(true)
    try {
      const deleted = await taskService.deleteTask(task._id, user)
      setIsDeleteConfirmOpen(false)
      if (typeof refreshAlertCount === 'function') {
        await refreshAlertCount()
      }
      toast.info(
        `Deleted ${deleted.taskKey}`,
        'Task removed from active views while preserving its immutable audit history.',
      )
      navigate(`/projects/${deleted.project}`)
    } catch (error) {
      setIsDeleteConfirmOpen(false)
      toast.error(
        'Could not delete task',
        error?.response?.data?.message || error?.message,
      )
    } finally {
      setIsDeleting(false)
    }
  }

  if (isLoading) {
    return (
      <div className="bg-card rounded-xl border border-slate-200 py-20 flex justify-center">
        <LoadingSpinner label="Loading task workspace..." />
      </div>
    )
  }

  if (accessDenied) {
    return (
      <div className="max-w-lg mx-auto my-8 bg-card rounded-xl border border-slate-200 p-8 text-center">
        <div className="mx-auto mb-4 h-11 w-11 rounded-lg bg-red-50 text-danger flex items-center justify-center">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="text-lg font-semibold text-slate-900">
          Task Access Restricted
        </h1>
        <p className="mt-2 text-sm text-slate-500 leading-relaxed">
          You do not belong to this task&rsquo;s project. Members can only access
          tasks within projects they belong to.
        </p>
        <div className="mt-6 flex justify-center">
          <Link to="/tasks">
            <Button variant="primary">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to All Tasks</span>
            </Button>
          </Link>
        </div>
      </div>
    )
  }

  if (errorMessage) {
    return (
      <div
        role="alert"
        className="bg-card rounded-xl border border-red-200 p-6 sm:p-8 text-center max-w-xl mx-auto"
      >
        <div className="mx-auto mb-3 h-11 w-11 rounded-lg bg-red-50 text-danger flex items-center justify-center">
          <AlertCircle className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="text-base font-semibold text-slate-900">
          Could not load task
        </h1>
        <p className="mt-1.5 text-sm text-slate-500">{errorMessage}</p>
        <div className="mt-5 flex justify-center gap-2.5">
          <Link to="/tasks">
            <Button variant="secondary">Back to All Tasks</Button>
          </Link>
          <Button variant="primary" onClick={reloadTaskData}>
            Try Again
          </Button>
        </div>
      </div>
    )
  }

  if (!task) {
    return (
      <EmptyState
        icon={ListTodo}
        title="Task not found"
        description="The requested task ID does not exist in this workspace."
        action={
          <Link to="/tasks">
            <Button variant="secondary">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to All Tasks</span>
            </Button>
          </Link>
        }
      />
    )
  }

  const project = task.projectDetails
  const isArchivedProject = Boolean(project?.isArchived)
  const isDeletedTask = Boolean(task.isDeleted)
  const isReadOnly = isArchivedProject || isDeletedTask
  const isTaskOverdue =
    !isDeletedTask &&
    task.status !== TASK_STATUSES.DONE &&
    isPastDue(task.dueDate)

  const blockers = task.blockerDetails || []
  const unfinishedBlockers = task.unfinishedBlockers || []
  const dependents = task.dependentDetails || []

  return (
    <div className="space-y-6 min-w-0">
      {/* Project Breadcrumb */}
      <nav
        aria-label="Task project breadcrumb"
        className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500"
      >
        <Link to="/projects" className="hover:text-slate-900">
          Projects
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        {project ? (
          <Link
            to={`/projects/${project._id}`}
            className="hover:text-slate-900 truncate max-w-xs"
          >
            {project.key} — {project.name}
          </Link>
        ) : (
          <span>Project</span>
        )}
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        <span className="font-semibold text-slate-900 whitespace-nowrap">
          {task.taskKey}
        </span>
      </nav>

      {/* Deleted Task Banner */}
      {isDeletedTask && (
        <div
          role="status"
          className="rounded-xl border border-red-200 bg-red-50 p-4 flex items-start gap-3"
        >
          <Trash2
            className="h-5 w-5 text-danger shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="text-xs text-red-900 leading-relaxed">
            <p className="font-semibold text-sm">
              This task has been deleted (read-only audit record)
            </p>
            <p className="mt-0.5">
              Deleted by {task.deletedByDetails?.name || 'a manager'}
              {task.deletedAt ? ` on ${formatUtcTimestamp(task.deletedAt)}` : ''}.
              It is excluded from active lists, project progress, and alerts,
              while its immutable timeline remains preserved below.
            </p>
          </div>
        </div>
      )}

      {/* Archived Project Banner */}
      {!isDeletedTask && isArchivedProject && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3"
        >
          <AlertTriangle
            className="h-5 w-5 text-amber-700 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="text-xs text-amber-900 leading-relaxed">
            <p className="font-semibold text-sm">
              Parent project {project.key} is archived — task is read-only
            </p>
            <p className="mt-0.5">
              Restore {project.name} before editing fields, transitioning task
              status, or posting comments.
            </p>
          </div>
        </div>
      )}

      {/* Header Card */}
      <div className="bg-card rounded-xl border border-slate-200 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="inline-flex items-center rounded-md bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-semibold text-primary whitespace-nowrap">
                {task.taskKey}
              </span>
              <StatusBadge status={task.status} />
              <PriorityBadge priority={task.priority} />
              {isTaskOverdue && (
                <span className="inline-flex items-center rounded-md bg-red-50 border border-red-200 px-2.5 py-0.5 text-xs font-semibold text-danger">
                  Overdue
                </span>
              )}
              {isDeletedTask && (
                <span className="inline-flex items-center rounded-md bg-red-100 border border-red-200 px-2.5 py-0.5 text-xs font-semibold text-danger">
                  Deleted
                </span>
              )}
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {task.title}
            </h1>
          </div>

          {!isReadOnly && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button variant="secondary" onClick={() => setIsEditOpen(true)}>
                <Pencil className="h-4 w-4" aria-hidden="true" />
                <span>Edit Task</span>
              </Button>

              {isManager && (
                <Button
                  variant="danger"
                  onClick={() => setIsDeleteConfirmOpen(true)}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Delete</span>
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Lifecycle Action Bar */}
        <div className="pt-4 border-t border-slate-100">
          <TaskStatusControls
            task={task}
            isReadOnly={isReadOnly}
            isTransitioning={isTransitioning}
            onTransition={handleStatusTransition}
          />
        </div>
      </div>

      {/* Main Content + Metadata Sidebar Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Description, Dependencies & Immutable Timeline */}
        <div className="lg:col-span-8 space-y-6 min-w-0">
          {/* Description Card */}
          <section
            aria-labelledby="task-desc-heading"
            className="bg-card rounded-xl border border-slate-200 p-5 sm:p-6"
          >
            <h2
              id="task-desc-heading"
              className="text-sm font-semibold uppercase tracking-wider text-slate-500 mb-3"
            >
              Description
            </h2>
            {task.description ? (
              <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                {task.description}
              </p>
            ) : (
              <p className="text-sm text-slate-400 italic">
                No description provided.
              </p>
            )}
          </section>

          {/* Blocking Dependencies Card */}
          <section
            aria-labelledby="task-deps-heading"
            className="bg-card rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2
                  id="task-deps-heading"
                  className="text-base font-semibold text-slate-900"
                >
                  Blocking Dependencies ({blockers.length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Tasks in {project?.key || 'this project'} that must be
                  completed before {task.taskKey} can move to Done
                </p>
              </div>

              {!isReadOnly && (
                <Button
                  variant="secondary"
                  onClick={() => setIsEditOpen(true)}
                >
                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Manage</span>
                </Button>
              )}
            </div>

            {unfinishedBlockers.length > 0 && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
              >
                <AlertTriangle
                  className="h-4 w-4 text-amber-700 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>
                  {task.status === TASK_STATUSES.DONE
                    ? `Upstream dependency reopened: ${unfinishedBlockers
                        .map((b) => b.taskKey)
                        .join(
                          ', ',
                        )} is no longer Done. Reopen ${task.taskKey} if rework is needed.`
                    : `${unfinishedBlockers.length} blocking ${
                        unfinishedBlockers.length === 1 ? 'task is' : 'tasks are'
                      } still unfinished (${unfinishedBlockers
                        .map((b) => b.taskKey)
                        .join(', ')}). ${task.taskKey} cannot move to Done yet.`}
                </span>
              </div>
            )}

            {blockers.length === 0 ? (
              <p className="text-sm text-slate-500">
                No blocking dependencies linked to {task.taskKey}.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
                {blockers.map((blocker) => (
                  <li
                    key={blocker._id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-4 py-3 hover:bg-slate-50"
                  >
                    <Link
                      to={`/tasks/${blocker._id}`}
                      className="flex items-center gap-2 min-w-0 group"
                    >
                      <span className="text-xs font-semibold text-primary whitespace-nowrap">
                        {blocker.taskKey}
                      </span>
                      <span className="text-sm font-medium text-slate-900 group-hover:text-primary truncate">
                        {blocker.title}
                      </span>
                    </Link>

                    <div className="flex items-center gap-2 shrink-0">
                      {blocker.isCompleted ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
                          <CheckCircle2
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Completed
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-amber-700">
                          Unfinished
                        </span>
                      )}
                      <StatusBadge status={blocker.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {dependents.length > 0 && (
              <div className="pt-3 border-t border-slate-100">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Tasks Waiting on {task.taskKey} ({dependents.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {dependents.map((dep) => (
                    <Link
                      key={dep._id}
                      to={`/tasks/${dep._id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-primary hover:text-primary"
                    >
                      <span className="font-semibold text-primary whitespace-nowrap">
                        {dep.taskKey}
                      </span>
                      <span className="truncate max-w-44">{dep.title}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Immutable Timeline & Comments */}
          <TaskTimeline
            events={events}
            isReadOnly={isReadOnly}
            readOnlyReason={
              isDeletedTask
                ? 'Comments cannot be added to a deleted task.'
                : 'Comments are disabled while the parent project is archived.'
            }
            onAddComment={handleAddComment}
          />
        </div>

        {/* Right Column: Metadata & Multi-Assignee Roster */}
        <aside className="lg:col-span-4 space-y-6 min-w-0">
          {/* Assignees Card */}
          <section
            aria-labelledby="task-assignees-heading"
            className="bg-card rounded-xl border border-slate-200 p-5"
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2
                id="task-assignees-heading"
                className="text-sm font-semibold text-slate-900 flex items-center gap-2"
              >
                <Users className="h-4 w-4 text-slate-400" aria-hidden="true" />
                <span>Assignees ({task.assigneeDetails?.length || 0})</span>
              </h2>

              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() => setIsEditOpen(true)}
                  className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                >
                  Change
                </button>
              )}
            </div>

            {!task.assigneeDetails || task.assigneeDetails.length === 0 ? (
              <p className="text-xs text-slate-500 py-1">
                Unassigned — no project members currently hold this task.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {task.assigneeDetails.map((member) => (
                  <li key={member._id} className="flex items-center gap-2.5">
                    <span
                      style={{
                        backgroundColor: member.avatarColor || '#4F46E5',
                      }}
                      className="h-7 w-7 rounded-full flex items-center justify-center text-[11px] font-semibold text-white shrink-0"
                      aria-hidden="true"
                    >
                      {getUserInitials(member.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {member.name}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {member.email}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Details Metadata Card */}
          <section
            aria-labelledby="task-meta-heading"
            className="bg-card rounded-xl border border-slate-200 p-5 space-y-3.5 text-xs"
          >
            <h2
              id="task-meta-heading"
              className="text-sm font-semibold text-slate-900"
            >
              Task Metadata
            </h2>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
              <span className="text-slate-500">Project</span>
              {project ? (
                <Link
                  to={`/projects/${project._id}`}
                  className="font-semibold text-primary hover:underline truncate"
                >
                  {project.key} — {project.name}
                </Link>
              ) : (
                <span className="text-slate-700">—</span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
              <span className="text-slate-500">Due Date</span>
              {task.dueDate ? (
                <span
                  className={`inline-flex items-center gap-1.5 font-semibold ${
                    isTaskOverdue ? 'text-danger' : 'text-slate-800'
                  }`}
                >
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{formatUtcDateWithYear(task.dueDate)}</span>
                </span>
              ) : (
                <span className="text-slate-400">No due date</span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
              <span className="text-slate-500">Created By</span>
              <span className="font-medium text-slate-800 truncate">
                {task.createdByDetails?.name || 'System'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
              <span className="text-slate-500">Created</span>
              <span className="text-slate-700">
                {formatUtcTimestamp(task.createdAt)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
              <span className="text-slate-500 flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Last Updated
              </span>
              <span className="text-slate-700">
                {formatUtcTimestamp(task.updatedAt)}
              </span>
            </div>
          </section>
        </aside>
      </div>

      {/* Edit Task Modal */}
      {!isReadOnly && isEditOpen && (
        <TaskFormModal
          isOpen={isEditOpen}
          onClose={() => setIsEditOpen(false)}
          mode="edit"
          initialTask={task}
          currentUser={user}
          onSaved={handleTaskEdited}
        />
      )}

      {/* Manager-Only Delete Confirmation Dialog */}
      {isManager && !isReadOnly && (
        <ConfirmDialog
          isOpen={isDeleteConfirmOpen}
          onClose={() => setIsDeleteConfirmOpen(false)}
          onConfirm={handleConfirmDelete}
          title={`Delete ${task.taskKey} — ${task.title}?`}
          description={
            dependents.length > 0
              ? `Note: ${dependents
                  .map((d) => d.taskKey)
                  .join(
                    ', ',
                  )} currently depends on ${task.taskKey}. Deletion is blocked until those dependency links are removed.`
              : `Deleting removes ${task.taskKey} from active task views, project progress, and overdue alerts while preserving its immutable audit history.`
          }
          confirmLabel="Delete Task"
          variant="danger"
          isConfirming={isDeleting}
        />
      )}
    </div>
  )
}
