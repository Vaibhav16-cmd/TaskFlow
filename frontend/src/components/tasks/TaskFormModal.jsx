import { AlertCircle, Lock, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_LIST,
} from '../../constants/taskConstants.js'
import { projectService } from '../../services/projectService.js'
import { taskService } from '../../services/taskService.js'
import Button from '../common/Button.jsx'
import Input from '../common/Input.jsx'
import LoadingSpinner from '../common/LoadingSpinner.jsx'
import Modal from '../common/Modal.jsx'
import StatusBadge from '../common/StatusBadge.jsx'

const PRIORITY_LABELS = {
  [TASK_PRIORITIES.LOW]: 'Low',
  [TASK_PRIORITIES.MEDIUM]: 'Medium',
  [TASK_PRIORITIES.HIGH]: 'High',
  [TASK_PRIORITIES.URGENT]: 'Urgent',
}

const isoToDateInput = (isoString) => {
  if (!isoString) return ''
  return String(isoString).slice(0, 10)
}

export default function TaskFormModal({
  isOpen,
  onClose,
  mode = 'create',
  initialTask = null,
  defaultProjectId = '',
  lockProject = false,
  currentUser,
  onSaved,
}) {
  const isEdit = mode === 'edit'

  const [projects, setProjects] = useState([])
  const [projectId, setProjectId] = useState(
    () => initialTask?.project || defaultProjectId || '',
  )
  const [title, setTitle] = useState(() => initialTask?.title || '')
  const [description, setDescription] = useState(
    () => initialTask?.description || '',
  )
  const [priority, setPriority] = useState(
    () => initialTask?.priority || TASK_PRIORITIES.MEDIUM,
  )
  const [dueDate, setDueDate] = useState(() =>
    isoToDateInput(initialTask?.dueDate),
  )
  const [selectedAssignees, setSelectedAssignees] = useState(() =>
    initialTask?.assignees ? [...initialTask.assignees] : [],
  )
  const [selectedBlockers, setSelectedBlockers] = useState(() =>
    initialTask?.blockedBy ? [...initialTask.blockedBy] : [],
  )

  const [assigneeSearch, setAssigneeSearch] = useState('')
  const [blockerSearch, setBlockerSearch] = useState('')

  const [projectTasks, setProjectTasks] = useState([])
  const [isLoadingProjects, setIsLoadingProjects] = useState(true)
  const [isLoadingContext, setIsLoadingContext] = useState(false)

  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // 1. Load accessible active projects
  useEffect(() => {
    if (!isOpen || !currentUser) return undefined
    let isMounted = true

    projectService
      .getActiveProjects(currentUser)
      .then((list) => {
        if (!isMounted) return
        setProjects(list)
        if (!isEdit && !projectId && list.length > 0) {
          setProjectId(defaultProjectId || list[0]._id)
        }
        setIsLoadingProjects(false)
      })
      .catch((error) => {
        if (!isMounted) return
        setSubmitError(error?.message || 'Unable to load projects.')
        setIsLoadingProjects(false)
      })

    return () => {
      isMounted = false
    }
  }, [isOpen, currentUser, isEdit, defaultProjectId, projectId])

  // 2. Load tasks belonging to the currently selected project (for same-project blocker options)
  useEffect(() => {
    if (!isOpen || !currentUser || !projectId) return undefined
    let isMounted = true

    taskService
      .getProjectTasks(projectId, currentUser)
      .then((tasks) => {
        if (isMounted) {
          setProjectTasks(tasks)
          setIsLoadingContext(false)
        }
      })
      .catch(() => {
        if (isMounted) {
          setProjectTasks([])
          setIsLoadingContext(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [isOpen, currentUser, projectId])

  const selectedProject =
    projects.find((p) => p._id === projectId) ||
    (isEdit ? initialTask?.projectDetails : null)

  const eligibleMembers = selectedProject?.memberDetails || []

  // Exclude self from dependency options; flag tasks that already depend on initialTask
  const eligibleBlockerTasks = projectTasks.filter(
    (t) => !t.isDeleted && (!initialTask || t._id !== initialTask._id),
  )

  const handleProjectSelectChange = (nextProjectId) => {
    setProjectId(nextProjectId)
    setSelectedAssignees([])
    setSelectedBlockers([])
    setIsLoadingContext(Boolean(nextProjectId))
    if (fieldErrors.project) {
      setFieldErrors((prev) => ({ ...prev, project: '' }))
    }
  }

  const toggleAssignee = (userId) => {
    setSelectedAssignees((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId],
    )
  }

  const toggleBlocker = (blockerId) => {
    setSelectedBlockers((prev) =>
      prev.includes(blockerId)
        ? prev.filter((id) => id !== blockerId)
        : [...prev, blockerId],
    )
  }

  const validate = () => {
    const errors = {}
    const trimmedTitle = title.trim()

    if (!projectId) {
      errors.project = 'Select an active project.'
    }

    if (!trimmedTitle) {
      errors.title = 'Task title is required.'
    } else if (trimmedTitle.length < 2 || trimmedTitle.length > 160) {
      errors.title = 'Task title must be between 2 and 160 characters.'
    }

    if (!TASK_PRIORITY_LIST.includes(priority)) {
      errors.priority = 'Select a valid priority.'
    }

    if (dueDate && Number.isNaN(new Date(`${dueDate}T18:00:00.000Z`).getTime())) {
      errors.dueDate = 'Enter a valid due date.'
    }

    setFieldErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSubmitError('')

    if (!validate()) return

    setIsSubmitting(true)
    try {
      let savedTask
      if (isEdit) {
        savedTask = await taskService.updateTask(
          initialTask._id,
          {
            title: title.trim(),
            description: description.trim(),
            priority,
            ...(dueDate !== isoToDateInput(initialTask.dueDate) && { dueDate: dueDate || null }),
            assignees: selectedAssignees,
            blockedBy: selectedBlockers,
          },
          currentUser,
        )
      } else {
        savedTask = await taskService.createTask(
          {
            project: projectId,
            title: title.trim(),
            description: description.trim(),
            priority,
            dueDate: dueDate || null,
            assignees: selectedAssignees,
            blockedBy: selectedBlockers,
          },
          currentUser,
        )
      }

      onSaved(savedTask)
    } catch (error) {
      setSubmitError(
        error?.response?.data?.message ||
          error?.message ||
          'Unable to save task.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const filteredMembers = eligibleMembers.filter((m) => {
    const q = assigneeSearch.trim().toLowerCase()
    if (!q) return true
    return (
      m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q)
    )
  })

  const filteredBlockers = eligibleBlockerTasks.filter((t) => {
    const q = blockerSearch.trim().toLowerCase()
    if (!q) return true
    return (
      t.taskKey.toLowerCase().includes(q) ||
      t.title.toLowerCase().includes(q)
    )
  })

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        isEdit ? `Edit Task — ${initialTask?.taskKey}` : 'Create New Task'
      }
      subtitle={
        isEdit
          ? 'Update task metadata, project-member assignees, or blocking dependencies.'
          : 'New tasks start in Backlog and receive a unique project key.'
      }
      size="lg"
      isBusy={isSubmitting}
      footer={
        <>
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="task-form"
            variant="primary"
            disabled={isSubmitting || isLoadingProjects}
          >
            {isSubmitting ? (
              <>
                <LoadingSpinner size="sm" label="" />
                <span>{isEdit ? 'Saving...' : 'Creating...'}</span>
              </>
            ) : isEdit ? (
              'Save Task Changes'
            ) : (
              'Create Task'
            )}
          </Button>
        </>
      }
    >
      {submitError && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-danger"
        >
          <AlertCircle
            className="h-4 w-4 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <span>{submitError}</span>
        </div>
      )}

      <form
        id="task-form"
        onSubmit={handleSubmit}
        noValidate
        className="space-y-4"
      >
        {/* Project Selector */}
        <div>
          <label
            htmlFor="task-project"
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            Project<span className="text-danger ml-0.5">*</span>
          </label>

          {isEdit || lockProject ? (
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">
              <span className="font-medium">
                {selectedProject
                  ? `${selectedProject.key} — ${selectedProject.name}`
                  : 'Selected Project'}
              </span>
              <Lock className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </div>
          ) : isLoadingProjects ? (
            <div className="py-2">
              <LoadingSpinner size="sm" label="Loading active projects..." />
            </div>
          ) : (
            <select
              id="task-project"
              value={projectId}
              onChange={(e) => handleProjectSelectChange(e.target.value)}
              disabled={isSubmitting}
              className="block w-full rounded-lg border border-slate-300 bg-card px-3.5 py-2.5 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="">Select active project...</option>
              {projects.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.key} — {p.name}
                </option>
              ))}
            </select>
          )}

          {fieldErrors.project && (
            <p className="mt-1.5 text-xs font-medium text-danger">
              {fieldErrors.project}
            </p>
          )}
        </div>

        {/* Task Title */}
        <Input
          id="task-title"
          label="Task title"
          placeholder="e.g., Implement webhook retry signature check"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value)
            if (fieldErrors.title) {
              setFieldErrors((prev) => ({ ...prev, title: '' }))
            }
          }}
          error={fieldErrors.title}
          disabled={isSubmitting}
          required
        />

        {/* Task Description */}
        <div>
          <label
            htmlFor="task-description"
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            Description
          </label>
          <textarea
            id="task-description"
            rows={3}
            placeholder="Describe acceptance criteria, technical details, or context..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={isSubmitting}
            className="block w-full rounded-lg border border-slate-300 bg-card px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        {/* Priority & Optional Due Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="task-priority"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Priority<span className="text-danger ml-0.5">*</span>
            </label>
            <select
              id="task-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              disabled={isSubmitting}
              className="block w-full rounded-lg border border-slate-300 bg-card px-3.5 py-2.5 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              {TASK_PRIORITY_LIST.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABELS[p] || p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="task-due-date"
                className="block text-sm font-medium text-slate-700"
              >
                Due date (optional)
              </label>
              {dueDate && (
                <button
                  type="button"
                  onClick={() => setDueDate('')}
                  className="text-xs font-medium text-primary hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <input
              id="task-due-date"
              type="date"
              value={dueDate}
              onChange={(e) => {
                setDueDate(e.target.value)
                if (fieldErrors.dueDate) {
                  setFieldErrors((prev) => ({ ...prev, dueDate: '' }))
                }
              }}
              disabled={isSubmitting}
              className="block w-full rounded-lg border border-slate-300 bg-card px-3.5 py-2 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            {fieldErrors.dueDate && (
              <p className="mt-1.5 text-xs font-medium text-danger">
                {fieldErrors.dueDate}
              </p>
            )}
          </div>
        </div>

        {/* Multi-Assignee Selector (Project Members Only) */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="task-assignee-search"
              className="block text-sm font-medium text-slate-700"
            >
              Assignees (project members only)
            </label>
            <span className="text-xs text-slate-500">
              {selectedAssignees.length === 0
                ? 'Unassigned'
                : `${selectedAssignees.length} selected`}
            </span>
          </div>

          <div className="relative mb-2">
            <Search
              className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="task-assignee-search"
              type="search"
              placeholder="Filter project members..."
              value={assigneeSearch}
              onChange={(e) => setAssigneeSearch(e.target.value)}
              disabled={!projectId || isSubmitting}
              className="block w-full rounded-lg border border-slate-300 bg-card pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
            {!projectId ? (
              <p className="p-3 text-xs text-slate-500 text-center">
                Select a project first to view eligible assignees.
              </p>
            ) : filteredMembers.length === 0 ? (
              <p className="p-3 text-xs text-slate-500 text-center">
                No project members match your search.
              </p>
            ) : (
              filteredMembers.map((member) => {
                const isChecked = selectedAssignees.includes(member._id)
                return (
                  <label
                    key={member._id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={isSubmitting}
                        onChange={() => toggleAssignee(member._id)}
                        className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                      />
                      <span className="font-medium text-slate-900 truncate">
                        {member.name}
                      </span>
                      <span className="text-slate-500 truncate">
                        ({member.email})
                      </span>
                    </div>
                    <span className="rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-600 shrink-0">
                      {member.role}
                    </span>
                  </label>
                )
              })
            )}
          </div>
        </div>

        {/* Multi-Blocker Selector (Same-Project Non-Deleted Tasks Only) */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="task-blocker-search"
              className="block text-sm font-medium text-slate-700"
            >
              Blocking tasks (same project)
            </label>
            <span className="text-xs text-slate-500">
              {selectedBlockers.length} blocking{' '}
              {selectedBlockers.length === 1 ? 'task' : 'tasks'}
            </span>
          </div>

          <div className="relative mb-2">
            <Search
              className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="task-blocker-search"
              type="search"
              placeholder="Filter tasks by key or title..."
              value={blockerSearch}
              onChange={(e) => setBlockerSearch(e.target.value)}
              disabled={!projectId || isSubmitting}
              className="block w-full rounded-lg border border-slate-300 bg-card pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
            {!projectId ? (
              <p className="p-3 text-xs text-slate-500 text-center">
                Select a project first to view candidate blocking tasks.
              </p>
            ) : isLoadingContext ? (
              <div className="p-3 flex justify-center">
                <LoadingSpinner size="sm" label="Loading project tasks..." />
              </div>
            ) : filteredBlockers.length === 0 ? (
              <p className="p-3 text-xs text-slate-500 text-center">
                No other active tasks exist in {selectedProject?.key || 'this project'}.
              </p>
            ) : (
              filteredBlockers.map((candidate) => {
                const isReciprocal =
                  isEdit &&
                  Array.isArray(candidate.blockedBy) &&
                  candidate.blockedBy.includes(initialTask._id)
                const isChecked = selectedBlockers.includes(candidate._id)

                return (
                  <label
                    key={candidate._id}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2 text-xs ${
                      isReciprocal
                        ? 'bg-slate-50 text-slate-400 cursor-not-allowed'
                        : 'hover:bg-slate-50 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={isSubmitting || isReciprocal}
                        onChange={() => toggleBlocker(candidate._id)}
                        className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                      />
                      <span className="font-semibold text-primary whitespace-nowrap">
                        {candidate.taskKey}
                      </span>
                      <span className="truncate text-slate-800">
                        {candidate.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isReciprocal && (
                        <span className="text-[10px] text-amber-700 font-medium">
                          Depends on {initialTask.taskKey}
                        </span>
                      )}
                      <StatusBadge status={candidate.status} />
                    </div>
                  </label>
                )
              })
            )}
          </div>
        </div>
      </form>
    </Modal>
  )
}
