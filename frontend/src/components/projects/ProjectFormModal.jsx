import { AlertCircle, Lock, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  PROJECT_KEY_PATTERN,
  normalizeProjectKey,
  projectService,
} from '../../services/projectService.js'
import { userService } from '../../services/userService.js'
import Button from '../common/Button.jsx'
import Input from '../common/Input.jsx'
import LoadingSpinner from '../common/LoadingSpinner.jsx'
import Modal from '../common/Modal.jsx'

export default function ProjectFormModal({
  isOpen,
  onClose,
  mode = 'create',
  initialProject = null,
  currentUser,
  onSaved,
}) {
  const isEdit = mode === 'edit'

  const [name, setName] = useState(() => initialProject?.name || '')
  const [key, setKey] = useState(() => initialProject?.key || '')
  const [description, setDescription] = useState(
    () => initialProject?.description || '',
  )
  const [owner, setOwner] = useState(
    () => initialProject?.owner || currentUser?._id || '',
  )
  const [selectedMembers, setSelectedMembers] = useState(() => {
    if (initialProject?.members) return [...initialProject.members]
    return currentUser?._id ? [currentUser._id] : []
  })
  const [memberSearch, setMemberSearch] = useState('')

  const [users, setUsers] = useState([])
  const [isLoadingUsers, setIsLoadingUsers] = useState(true)
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (!isOpen || !currentUser) return undefined
    let isMounted = true

    userService
      .getUsers(currentUser)
      .then((list) => {
        if (isMounted) {
          setUsers(list)
          setIsLoadingUsers(false)
        }
      })
      .catch((error) => {
        if (isMounted) {
          setSubmitError(error?.message || 'Unable to load workspace users.')
          setIsLoadingUsers(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [isOpen, currentUser])

  const handleOwnerChange = (nextOwnerId) => {
    setOwner(nextOwnerId)
    if (fieldErrors.owner) {
      setFieldErrors((prev) => ({ ...prev, owner: '' }))
    }
    if (!isEdit && nextOwnerId && !selectedMembers.includes(nextOwnerId)) {
      setSelectedMembers((prev) => [...prev, nextOwnerId])
    }
  }

  const toggleMember = (userId) => {
    if (userId === owner) return // Owner is always included in membership
    setSelectedMembers((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId],
    )
  }

  const validate = () => {
    const errors = {}
    const trimmedName = name.trim()
    const normalizedKey = normalizeProjectKey(key)
    const trimmedDesc = description.trim()

    if (!trimmedName) {
      errors.name = 'Project name is required.'
    } else if (trimmedName.length < 2 || trimmedName.length > 100) {
      errors.name = 'Project name must be between 2 and 100 characters.'
    }

    if (!isEdit) {
      if (!normalizedKey) {
        errors.key = 'Project key is required.'
      } else if (!PROJECT_KEY_PATTERN.test(normalizedKey)) {
        errors.key =
          'Use 2–6 uppercase letters or numbers starting with a letter (e.g., ACME).'
      }
    }

    if (!trimmedDesc) {
      errors.description = 'Project description is required.'
    }

    if (!owner) {
      errors.owner = 'Select a project owner.'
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
      let savedProject
      if (isEdit) {
        savedProject = await projectService.updateProject(
          initialProject._id,
          {
            name: name.trim(),
            description: description.trim(),
            owner,
          },
          currentUser,
        )
      } else {
        const finalMembers = Array.from(new Set([...selectedMembers, owner]))
        savedProject = await projectService.createProject(
          {
            name: name.trim(),
            key: normalizeProjectKey(key),
            description: description.trim(),
            owner,
            members: finalMembers,
          },
          currentUser,
        )
      }

      onSaved(savedProject)
    } catch (error) {
      setSubmitError(
        error?.response?.data?.message ||
          error?.message ||
          'Unable to save project.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const filteredUsers = users.filter((u) => {
    const q = memberSearch.trim().toLowerCase()
    if (!q) return true
    return (
      u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
    )
  })

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? `Edit Project — ${initialProject?.key}` : 'Create Project'}
      subtitle={
        isEdit
          ? 'Update project details or transfer project ownership.'
          : 'Set up a new client project, assign an owner, and choose initial team members.'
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
            form="project-form"
            variant="primary"
            disabled={isSubmitting || isLoadingUsers}
          >
            {isSubmitting ? (
              <>
                <LoadingSpinner size="sm" label="" />
                <span>{isEdit ? 'Saving...' : 'Creating...'}</span>
              </>
            ) : isEdit ? (
              'Save Changes'
            ) : (
              'Create Project'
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
        id="project-form"
        onSubmit={handleSubmit}
        noValidate
        className="space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-8">
            <Input
              id="project-name"
              label="Project name"
              placeholder="e.g., Cloud Billing Portal Modernization"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                if (fieldErrors.name) {
                  setFieldErrors((prev) => ({ ...prev, name: '' }))
                }
              }}
              error={fieldErrors.name}
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="sm:col-span-4">
            <Input
              id="project-key"
              label="Project key"
              placeholder="ACME"
              maxLength={6}
              value={key}
              onChange={(e) => {
                if (isEdit) return
                setKey(e.target.value.toUpperCase())
                if (fieldErrors.key) {
                  setFieldErrors((prev) => ({ ...prev, key: '' }))
                }
              }}
              error={fieldErrors.key}
              helperText={
                isEdit
                  ? 'Immutable after creation'
                  : '2–6 chars (e.g., ACME)'
              }
              disabled={isEdit || isSubmitting}
              required={!isEdit}
              rightElement={
                isEdit ? (
                  <Lock
                    className="h-4 w-4 text-slate-400 mr-1"
                    aria-hidden="true"
                  />
                ) : null
              }
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="project-description"
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            Description<span className="text-danger ml-0.5">*</span>
          </label>
          <textarea
            id="project-description"
            rows={3}
            required
            aria-invalid={Boolean(fieldErrors.description)}
            placeholder="Summarize project scope, deliverables, and key goals..."
            value={description}
            onChange={(e) => {
              setDescription(e.target.value)
              if (fieldErrors.description) {
                setFieldErrors((prev) => ({ ...prev, description: '' }))
              }
            }}
            disabled={isSubmitting}
            className={`block w-full rounded-lg border bg-card px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 ${
              fieldErrors.description
                ? 'border-danger focus:border-danger focus:ring-danger/20'
                : 'border-slate-300 focus:border-primary focus:ring-primary/20'
            }`}
          />
          {fieldErrors.description && (
            <p className="mt-1.5 text-xs font-medium text-danger">
              {fieldErrors.description}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="project-owner"
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            Project owner<span className="text-danger ml-0.5">*</span>
          </label>
          {isLoadingUsers ? (
            <div className="py-2">
              <LoadingSpinner size="sm" label="Loading users..." />
            </div>
          ) : (
            <select
              id="project-owner"
              value={owner}
              onChange={(e) => handleOwnerChange(e.target.value)}
              disabled={isSubmitting}
              className="block w-full rounded-lg border border-slate-300 bg-card px-3.5 py-2.5 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="">Select owner...</option>
              {users.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name} ({u.role} — {u.email})
                </option>
              ))}
            </select>
          )}
          {fieldErrors.owner && (
            <p className="mt-1.5 text-xs font-medium text-danger">
              {fieldErrors.owner}
            </p>
          )}
          <p className="mt-1.5 text-xs text-slate-500">
            {isEdit
              ? 'If ownership is transferred to a user not yet on the project, they are automatically added to project membership.'
              : 'The project owner is automatically included in project membership.'}
          </p>
        </div>

        {!isEdit && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="initial-member-search"
                className="block text-sm font-medium text-slate-700"
              >
                Initial project members
              </label>
              <span className="text-xs text-slate-500">
                {new Set([...selectedMembers, owner].filter(Boolean)).size}{' '}
                selected
              </span>
            </div>

            <div className="relative mb-2.5">
              <Search
                className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="initial-member-search"
                type="search"
                placeholder="Filter users by name or email..."
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                disabled={isSubmitting}
                className="block w-full rounded-lg border border-slate-300 bg-card pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
              {filteredUsers.length === 0 ? (
                <p className="p-3 text-xs text-slate-500 text-center">
                  No users match &ldquo;{memberSearch}&rdquo;.
                </p>
              ) : (
                filteredUsers.map((u) => {
                  const isOwnerUser = u._id === owner
                  const isChecked =
                    isOwnerUser || selectedMembers.includes(u._id)

                  return (
                    <label
                      key={u._id}
                      className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs ${
                        isOwnerUser
                          ? 'bg-indigo-50/50 cursor-default'
                          : 'hover:bg-slate-50 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          disabled={isOwnerUser || isSubmitting}
                          onChange={() => toggleMember(u._id)}
                          className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                        />
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 truncate">
                            {u.name}
                          </p>
                          <p className="text-slate-500 truncate">{u.email}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isOwnerUser && (
                          <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                            Owner
                          </span>
                        )}
                        <span className="rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-600">
                          {u.role}
                        </span>
                      </div>
                    </label>
                  )
                })
              )}
            </div>
          </div>
        )}
      </form>
    </Modal>
  )
}
