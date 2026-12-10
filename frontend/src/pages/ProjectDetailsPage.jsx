import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowLeft,
  FolderKanban,
  ListTodo,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  ShieldAlert,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import Button from '../components/common/Button.jsx'
import ConfirmDialog from '../components/common/ConfirmDialog.jsx'
import EmptyState from '../components/common/EmptyState.jsx'
import LoadingSpinner from '../components/common/LoadingSpinner.jsx'
import PageHeader from '../components/common/PageHeader.jsx'
import ProjectFormModal from '../components/projects/ProjectFormModal.jsx'
import ProjectMembersModal from '../components/projects/ProjectMembersModal.jsx'
import TaskFormModal from '../components/tasks/TaskFormModal.jsx'
import TaskTable from '../components/tasks/TaskTable.jsx'
import { useAuth } from '../context/useAuth.js'
import { useToast } from '../context/useToast.js'
import { projectService } from '../services/projectService.js'
import { taskService } from '../services/taskService.js'
import { getUserInitials } from '../utils/userUtils.js'

export default function ProjectDetailsPage() {
  const { projectId } = useParams()
  const { user, isManager } = useAuth()
  const toast = useToast()
  const outletContext = useOutletContext() || {}
  const refreshAlertCount = outletContext.refreshAlertCount

  const [project, setProject] = useState(null)
  const [tasks, setTasks] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [accessDenied, setAccessDenied] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isMembersOpen, setIsMembersOpen] = useState(false)
  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false)
  const [isArchiveConfirmOpen, setIsArchiveConfirmOpen] = useState(false)
  const [isMutatingArchive, setIsMutatingArchive] = useState(false)

  const reloadProjectWorkspace = useCallback(async () => {
    if (!user || !projectId) return
    setIsLoading(true)
    setAccessDenied(false)
    setErrorMessage('')

    try {
      const loadedProject = await projectService.getProjectById(projectId, user)
      if (!loadedProject) {
        setProject(null)
        setTasks([])
        return
      }
      const loadedTasks = await taskService.getProjectTasks(projectId, user)
      setProject(loadedProject)
      setTasks(loadedTasks)
    } catch (error) {
      if (error?.status === 403 || error?.response?.status === 403) {
        setAccessDenied(true)
        setProject(null)
        setTasks([])
      } else {
        setErrorMessage(
          error?.response?.data?.message ||
            error?.message ||
            'Unable to load project workspace.',
        )
      }
    } finally {
      setIsLoading(false)
    }
  }, [projectId, user])

  useEffect(() => {
    if (!user || !projectId) return undefined
    let isMounted = true

    const fetchInitial = async () => {
      try {
        const loadedProject = await projectService.getProjectById(
          projectId,
          user,
        )
        if (!isMounted) return

        if (!loadedProject) {
          setProject(null)
          setTasks([])
          setAccessDenied(false)
          setErrorMessage('')
          setIsLoading(false)
          return
        }

        const loadedTasks = await taskService.getProjectTasks(projectId, user)
        if (!isMounted) return

        setProject(loadedProject)
        setTasks(loadedTasks)
        setAccessDenied(false)
        setErrorMessage('')
        setIsLoading(false)
      } catch (error) {
        if (!isMounted) return
        if (error?.status === 403 || error?.response?.status === 403) {
          setAccessDenied(true)
          setProject(null)
          setTasks([])
        } else {
          setErrorMessage(
            error?.response?.data?.message ||
              error?.message ||
              'Unable to load project workspace.',
          )
        }
        setIsLoading(false)
      }
    }

    fetchInitial()
    return () => {
      isMounted = false
    }
  }, [projectId, user])

  const handleProjectEdited = (updatedProject) => {
    setProject(updatedProject)
    setIsEditOpen(false)
    toast.success(
      'Project updated',
      `Saved changes to ${updatedProject.key} — ${updatedProject.name}.`,
    )
  }

  const handleMemberAdded = async (updatedProject, message) => {
    setProject(updatedProject)
    toast.success('Member added', message)
  }

  const handleMemberRemoved = async (result, removedName) => {
    setProject(result.project)
    const updatedTasks = await taskService.getProjectTasks(projectId, user)
    setTasks(updatedTasks)
    if (typeof refreshAlertCount === 'function') {
      await refreshAlertCount()
    }

    const unassignNote =
      result.unassignedTaskCount > 0
        ? `Unassigned from ${result.unassignedTaskCount} project ${
            result.unassignedTaskCount === 1 ? 'task' : 'tasks'
          } (${result.affectedTaskKeys.join(', ')}).`
        : 'No task assignments were affected.'

    toast.success(
      `Removed ${removedName} from ${result.project.key}`,
      unassignNote,
    )
  }

  const handleTaskCreated = async (createdTask) => {
    setIsCreateTaskOpen(false)
    const [refreshedProject, refreshedTasks] = await Promise.all([
      projectService.getProjectById(projectId, user),
      taskService.getProjectTasks(projectId, user),
    ])
    setProject(refreshedProject)
    setTasks(refreshedTasks)
    if (typeof refreshAlertCount === 'function') {
      await refreshAlertCount()
    }
    toast.success(
      `Created ${createdTask.taskKey}`,
      `${createdTask.title} added to ${refreshedProject?.key || 'project'} in Backlog.`,
    )
  }

  const handleConfirmArchive = async () => {
    if (!project) return
    setIsMutatingArchive(true)
    try {
      const archived = await projectService.archiveProject(project._id, user)
      setProject(archived)
      setIsArchiveConfirmOpen(false)
      if (typeof refreshAlertCount === 'function') {
        await refreshAlertCount()
      }
      toast.info(
        `Archived ${archived.key}`,
        'Project is now read-only and excluded from active views and dashboard metrics.',
      )
    } catch (error) {
      toast.error(
        'Could not archive project',
        error?.response?.data?.message || error?.message,
      )
    } finally {
      setIsMutatingArchive(false)
    }
  }

  const handleRestoreProject = async () => {
    if (!project) return
    setIsMutatingArchive(true)
    try {
      const restored = await projectService.restoreProject(project._id, user)
      setProject(restored)
      if (typeof refreshAlertCount === 'function') {
        await refreshAlertCount()
      }
      toast.success(
        `Restored ${restored.key}`,
        `${restored.name} is active again with all tasks and history intact.`,
      )
    } catch (error) {
      toast.error(
        'Could not restore project',
        error?.response?.data?.message || error?.message,
      )
    } finally {
      setIsMutatingArchive(false)
    }
  }

  if (isLoading) {
    return (
      <div className="bg-card rounded-xl border border-slate-200 py-20 flex justify-center">
        <LoadingSpinner label="Loading project workspace..." />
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
          Project Access Restricted
        </h1>
        <p className="mt-2 text-sm text-slate-500 leading-relaxed">
          You are not a member of this project. Members can only view projects
          they belong to.
        </p>
        <div className="mt-6 flex justify-center">
          <Link to="/projects">
            <Button variant="primary">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to My Projects</span>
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
          Could not load project
        </h1>
        <p className="mt-1.5 text-sm text-slate-500">{errorMessage}</p>
        <div className="mt-5 flex justify-center gap-2.5">
          <Link to="/projects">
            <Button variant="secondary">Back to Projects</Button>
          </Link>
          <Button variant="primary" onClick={reloadProjectWorkspace}>
            Try Again
          </Button>
        </div>
      </div>
    )
  }

  if (!project) {
    return (
      <EmptyState
        icon={FolderKanban}
        title="Project not found"
        description="The requested project ID does not exist in this workspace."
        action={
          <Link to="/projects">
            <Button variant="secondary">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Projects</span>
            </Button>
          </Link>
        }
      />
    )
  }

  const { taskStats, ownerDetails, memberDetails = [], memberTaskCounts = {} } =
    project

  return (
    <div className="space-y-6 min-w-0">
      <div>
        <Link
          to={project.isArchived && isManager ? '/archived-projects' : '/projects'}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-3"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {project.isArchived && isManager
              ? 'Back to Archived Projects'
              : 'Back to Projects'}
          </span>
        </Link>

        <PageHeader
          title={project.name}
          description={project.description}
          badge={
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-md bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-semibold text-primary">
                {project.key}
              </span>
              {project.isArchived ? (
                <span className="inline-flex items-center rounded-md bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                  Archived (Read-Only)
                </span>
              ) : (
                <span className="inline-flex items-center rounded-md bg-green-50 border border-green-200 px-2.5 py-0.5 text-xs font-medium text-success">
                  Active
                </span>
              )}
            </div>
          }
          actions={
            <>
              {!project.isArchived && (
                <Button
                  variant="primary"
                  onClick={() => setIsCreateTaskOpen(true)}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Create Task</span>
                </Button>
              )}

              {isManager &&
                (project.isArchived ? (
                  <Button
                    variant="primary"
                    onClick={handleRestoreProject}
                    disabled={isMutatingArchive}
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {isMutatingArchive ? 'Restoring...' : 'Restore Project'}
                    </span>
                  </Button>
                ) : (
                  <>
                    <Button
                      variant="secondary"
                      onClick={() => setIsEditOpen(true)}
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      <span>Edit Project</span>
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => setIsMembersOpen(true)}
                    >
                      <Users className="h-4 w-4" aria-hidden="true" />
                      <span>Manage Members</span>
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => setIsArchiveConfirmOpen(true)}
                    >
                      <Archive className="h-4 w-4" aria-hidden="true" />
                      <span>Archive</span>
                    </Button>
                  </>
                ))}
            </>
          }
        />
      </div>

      {/* Archived Read-Only Banner */}
      {project.isArchived && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="h-5 w-5 text-amber-700 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="text-xs text-amber-900 leading-relaxed">
              <p className="font-semibold text-sm">
                This project is archived and read-only
              </p>
              <p className="mt-0.5">
                All tasks, memberships, dependencies, and timeline events are
                preserved, and the project is excluded from default views,
                dashboard analytics, and active overdue alerts until restored.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Overview & Roster Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Progress & Metadata Card */}
        <section
          aria-labelledby="project-overview-heading"
          className="lg:col-span-5 bg-card rounded-xl border border-slate-200 p-5 sm:p-6 flex flex-col justify-between"
        >
          <div>
            <h2
              id="project-overview-heading"
              className="text-base font-semibold text-slate-900"
            >
              Project Progress
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Task completion summary and ownership details
            </p>

            <div className="mt-5">
              <div className="flex items-baseline justify-between mb-2">
                <span className="text-2xl font-bold text-slate-900">
                  {taskStats.completionPercentage}%
                </span>
                <span className="text-xs font-medium text-slate-600">
                  {taskStats.completedTasks} of {taskStats.totalTasks} completed
                </span>
              </div>

              <div
                role="progressbar"
                aria-label="Project completion percentage"
                aria-valuenow={taskStats.completionPercentage}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden"
              >
                <div
                  style={{ width: `${taskStats.completionPercentage}%` }}
                  className={`h-full rounded-full ${
                    taskStats.completionPercentage === 100
                      ? 'bg-success'
                      : 'bg-primary'
                  }`}
                />
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg bg-slate-50 border border-slate-100 p-3">
                  <p className="text-lg font-bold text-slate-900">
                    {taskStats.totalTasks}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500">
                    Total Tasks
                  </p>
                </div>
                <div className="rounded-lg bg-indigo-50/60 border border-indigo-100 p-3">
                  <p className="text-lg font-bold text-primary">
                    {taskStats.openTasks}
                  </p>
                  <p className="text-[11px] font-medium text-slate-600">
                    Open
                  </p>
                </div>
                <div className="rounded-lg bg-green-50/70 border border-green-100 p-3">
                  <p className="text-lg font-bold text-success">
                    {taskStats.completedTasks}
                  </p>
                  <p className="text-[11px] font-medium text-slate-600">
                    Done
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Project Owner
              </p>
              <div className="mt-1.5 flex items-center gap-2.5">
                <span
                  style={{
                    backgroundColor: ownerDetails?.avatarColor || '#4F46E5',
                  }}
                  className="h-8 w-8 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0"
                  aria-hidden="true"
                >
                  {getUserInitials(ownerDetails?.name)}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {ownerDetails?.name || 'Unknown Owner'}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {ownerDetails?.email}
                  </p>
                </div>
              </div>
            </div>

            <span className="rounded-md bg-slate-100 border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 shrink-0">
              Key: {project.key}
            </span>
          </div>
        </section>

        {/* Project Team Roster Card */}
        <section
          aria-labelledby="project-members-heading"
          className="lg:col-span-7 bg-card rounded-xl border border-slate-200 p-5 sm:p-6 flex flex-col"
        >
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2
                id="project-members-heading"
                className="text-base font-semibold text-slate-900"
              >
                Project Team ({memberDetails.length})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Only members of {project.key} can view this project or be
                assigned to its tasks
              </p>
            </div>

            {isManager && !project.isArchived && (
              <Button
                variant="secondary"
                onClick={() => setIsMembersOpen(true)}
              >
                <Users className="h-4 w-4" aria-hidden="true" />
                <span>Manage</span>
              </Button>
            )}
          </div>

          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
            {memberDetails.map((member) => {
              const isOwner = member._id === project.owner
              const assignedCount = memberTaskCounts[member._id] || 0

              return (
                <li
                  key={member._id}
                  className="flex items-center justify-between gap-3 px-4 py-3 bg-card"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      style={{
                        backgroundColor: member.avatarColor || '#4F46E5',
                      }}
                      className="h-8 w-8 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0"
                      aria-hidden="true"
                    >
                      {getUserInitials(member.name)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-medium text-slate-900 truncate">
                          {member.name}
                        </span>
                        <span className="rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                          {member.role}
                        </span>
                        {isOwner && (
                          <span className="inline-flex items-center gap-1 rounded bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                            <Lock
                              className="h-2.5 w-2.5"
                              aria-hidden="true"
                            />
                            Owner
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate">
                        {member.email}
                      </p>
                    </div>
                  </div>

                  <span className="text-xs font-medium text-slate-600 shrink-0">
                    {assignedCount} {assignedCount === 1 ? 'task' : 'tasks'}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      </div>

      {/* Project Tasks List */}
      <section aria-labelledby="project-tasks-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
              id="project-tasks-heading"
              className="text-base font-semibold text-slate-900"
            >
              Project Tasks ({tasks.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Select any task key or title to open its lifecycle controls,
              dependencies, and immutable activity timeline.
            </p>
          </div>

          {!project.isArchived && (
            <Button
              variant="secondary"
              onClick={() => setIsCreateTaskOpen(true)}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Task</span>
            </Button>
          )}
        </div>

        <TaskTable
          tasks={tasks}
          showProjectColumn={false}
          emptyIcon={ListTodo}
          emptyTitle={`No tasks in ${project.key} yet`}
          emptyDescription="Create the first task in this project to begin tracking assignments, dependencies, and status transitions."
          emptyAction={
            !project.isArchived ? (
              <Button
                variant="primary"
                onClick={() => setIsCreateTaskOpen(true)}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create First Task</span>
              </Button>
            ) : null
          }
        />
      </section>

      {/* Create Task Modal (Managers & Project Members when Active) */}
      {!project.isArchived && isCreateTaskOpen && (
        <TaskFormModal
          isOpen={isCreateTaskOpen}
          onClose={() => setIsCreateTaskOpen(false)}
          mode="create"
          defaultProjectId={project._id}
          lockProject={true}
          currentUser={user}
          onSaved={handleTaskCreated}
        />
      )}

      {/* Manager Modals */}
      {isManager && isEditOpen && !project.isArchived && (
        <ProjectFormModal
          isOpen={isEditOpen}
          onClose={() => setIsEditOpen(false)}
          mode="edit"
          initialProject={project}
          currentUser={user}
          onSaved={handleProjectEdited}
        />
      )}

      {isManager && isMembersOpen && !project.isArchived && (
        <ProjectMembersModal
          isOpen={isMembersOpen}
          onClose={() => setIsMembersOpen(false)}
          project={project}
          currentUser={user}
          onProjectUpdated={handleMemberAdded}
          onMemberRemoved={handleMemberRemoved}
        />
      )}

      {isManager && (
        <ConfirmDialog
          isOpen={isArchiveConfirmOpen}
          onClose={() => setIsArchiveConfirmOpen(false)}
          onConfirm={handleConfirmArchive}
          title={`Archive ${project.key} — ${project.name}?`}
          description="Archiving hides this project and its tasks from default active views, dashboard analytics, and overdue alert counts without deleting any tasks, memberships, dependencies, or timeline history. You can restore it anytime from Archived Projects."
          confirmLabel="Archive Project"
          variant="danger"
          isConfirming={isMutatingArchive}
        />
      )}
    </div>
  )
}
