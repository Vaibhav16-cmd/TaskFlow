import {
  AlertCircle,
  AlertTriangle,
  Lock,
  Search,
  UserMinus,
  UserPlus,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { projectService } from '../../services/projectService.js'
import { userService } from '../../services/userService.js'
import { getUserInitials } from '../../utils/userUtils.js'
import Button from '../common/Button.jsx'
import LoadingSpinner from '../common/LoadingSpinner.jsx'
import Modal from '../common/Modal.jsx'

export default function ProjectMembersModal({
  isOpen,
  onClose,
  project,
  currentUser,
  onProjectUpdated,
  onMemberRemoved,
}) {
  const [allUsers, setAllUsers] = useState([])
  const [isLoadingUsers, setIsLoadingUsers] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [pendingRemovalUser, setPendingRemovalUser] = useState(null)
  const [busyUserId, setBusyUserId] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    if (!isOpen || !currentUser) return undefined
    let isMounted = true

    userService
      .getUsers(currentUser)
      .then((users) => {
        if (isMounted) {
          setAllUsers(users)
          setIsLoadingUsers(false)
        }
      })
      .catch((error) => {
        if (isMounted) {
          setErrorMessage(error?.message || 'Unable to load workspace users.')
          setIsLoadingUsers(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [isOpen, currentUser])

  if (!project) return null

  const memberIds = new Set(project.members || [])
  const memberTaskCounts = project.memberTaskCounts || {}

  const handleAddMember = async (targetUser) => {
    setErrorMessage('')
    setBusyUserId(targetUser._id)
    try {
      const updatedProject = await projectService.addProjectMember(
        project._id,
        targetUser._id,
        currentUser,
      )
      onProjectUpdated(updatedProject, `Added ${targetUser.name} to ${project.key}.`)
    } catch (error) {
      setErrorMessage(
        error?.response?.data?.message ||
          error?.message ||
          'Unable to add project member.',
      )
    } finally {
      setBusyUserId('')
    }
  }

  const handleConfirmRemove = async () => {
    if (!pendingRemovalUser) return
    setErrorMessage('')
    setBusyUserId(pendingRemovalUser._id)
    try {
      const result = await projectService.removeProjectMember(
        project._id,
        pendingRemovalUser._id,
        currentUser,
      )
      const removedName = pendingRemovalUser.name
      setPendingRemovalUser(null)
      onMemberRemoved(result, removedName)
    } catch (error) {
      setErrorMessage(
        error?.response?.data?.message ||
          error?.message ||
          'Unable to remove project member.',
      )
    } finally {
      setBusyUserId('')
    }
  }

  const normalizedSearch = searchQuery.trim().toLowerCase()
  const filteredUsers = allUsers.filter((u) => {
    if (!normalizedSearch) return true
    return (
      u.name.toLowerCase().includes(normalizedSearch) ||
      u.email.toLowerCase().includes(normalizedSearch)
    )
  })

  const pendingTaskCount = pendingRemovalUser
    ? memberTaskCounts[pendingRemovalUser._id] || 0
    : 0

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Manage Members — ${project.key}`}
      subtitle="Control who can view this project and hold task assignments."
      size="lg"
      isBusy={Boolean(busyUserId)}
      footer={
        <Button
          variant="secondary"
          onClick={onClose}
          disabled={Boolean(busyUserId)}
        >
          Done
        </Button>
      }
    >
      <div className="space-y-6">
        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-danger"
          >
            <AlertCircle
              className="h-4 w-4 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Inline confirmation banner before removing a member */}
        {pendingRemovalUser && (
          <div
            role="alert"
            className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="h-5 w-5 text-amber-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="text-xs text-amber-900 leading-relaxed">
                <p className="font-semibold text-sm">
                  Remove {pendingRemovalUser.name} from {project.key}?
                </p>
                <p className="mt-1">
                  {pendingTaskCount > 0
                    ? `${pendingRemovalUser.name} will lose access to ${project.key}, be automatically unassigned from ${pendingTaskCount} project ${
                        pendingTaskCount === 1 ? 'task' : 'tasks'
                      } (preserving other assignees), and an immutable unassignment event will be recorded on each affected task.`
                    : `${pendingRemovalUser.name} currently has 0 assigned tasks in ${project.key} and will immediately lose access to this project.`}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => setPendingRemovalUser(null)}
                disabled={Boolean(busyUserId)}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={handleConfirmRemove}
                disabled={Boolean(busyUserId)}
              >
                {busyUserId === pendingRemovalUser._id
                  ? 'Removing...'
                  : 'Confirm Removal'}
              </Button>
            </div>
          </div>
        )}

        {/* Current Members Section */}
        <section aria-labelledby="current-members-heading">
          <div className="flex items-center justify-between mb-2.5">
            <h3
              id="current-members-heading"
              className="text-xs font-semibold uppercase tracking-wider text-slate-500"
            >
              Current Project Members ({project.memberDetails?.length || 0})
            </h3>
          </div>

          <ul className="rounded-xl border border-slate-200 divide-y divide-slate-100">
            {(project.memberDetails || []).map((member) => {
              const isOwner = member._id === project.owner
              const assignedCount = memberTaskCounts[member._id] || 0

              return (
                <li
                  key={member._id}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      style={{ backgroundColor: member.avatarColor || '#4F46E5' }}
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
                            <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                            Owner
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate">
                        {member.email} &middot; {assignedCount} assigned{' '}
                        {assignedCount === 1 ? 'task' : 'tasks'}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 flex justify-end">
                    {isOwner ? (
                      <span
                        title="Transfer project ownership in Edit Project before removing this user."
                        className="text-xs text-slate-400 italic"
                      >
                        Owner protected
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(busyUserId)}
                        onClick={() => setPendingRemovalUser(member)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50/70 px-2.5 py-1.5 text-xs font-medium text-danger hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-danger disabled:opacity-50 cursor-pointer"
                      >
                        <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>

        {/* Add Workspace Users Section */}
        <section aria-labelledby="add-members-heading">
          <h3
            id="add-members-heading"
            className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5"
          >
            Workspace Directory
          </h3>

          <div className="relative mb-3">
            <Search
              className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search workspace users"
              placeholder="Search users by name or email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="block w-full rounded-lg border border-slate-300 bg-card pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          {isLoadingUsers ? (
            <div className="py-6 flex justify-center">
              <LoadingSpinner size="sm" label="Loading directory..." />
            </div>
          ) : (
            <ul className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
              {filteredUsers.length === 0 ? (
                <li className="p-4 text-xs text-slate-500 text-center">
                  No users match &ldquo;{searchQuery}&rdquo;.
                </li>
              ) : (
                filteredUsers.map((u) => {
                  const isAlreadyMember = memberIds.has(u._id)
                  const isAdding = busyUserId === u._id

                  return (
                    <li
                      key={u._id}
                      className="flex items-center justify-between gap-3 px-4 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {u.name}{' '}
                          <span className="font-normal text-slate-500">
                            ({u.role})
                          </span>
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {u.email}
                        </p>
                      </div>

                      {isAlreadyMember ? (
                        <span className="rounded-md bg-slate-100 border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-500 shrink-0">
                          Member
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={Boolean(busyUserId)}
                          onClick={() => handleAddMember(u)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-medium text-white hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50 shrink-0 cursor-pointer"
                        >
                          <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          {isAdding ? 'Adding...' : 'Add'}
                        </button>
                      )}
                    </li>
                  )
                })
              )}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  )
}
