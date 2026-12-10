import apiClient from './apiClient.js'
import { APP_CONFIG } from '../constants/appConfig.js'
import { ROLES, TASK_STATUSES } from '../constants/taskConstants.js'
import { generateMockObjectId, mockStore } from '../mocks/mockStore.js'

const delay = (ms = 100) => new Promise((resolve) => setTimeout(resolve, ms))

export const PROJECT_KEY_PATTERN = /^[A-Z][A-Z0-9]{1,5}$/

export function normalizeProjectKey(rawKey) {
  return String(rawKey || '')
    .trim()
    .toUpperCase()
}

function createServiceError(message, status = 400) {
  const error = new Error(message)
  error.status = status
  return error
}

function resolveStoredActor(currentUser, users) {
  if (!currentUser || !currentUser._id) {
    throw createServiceError('Authentication is required.', 401)
  }
  const storedUser = users.find((u) => u._id === currentUser._id)
  if (!storedUser) {
    throw createServiceError('Authenticated user record not found.', 401)
  }
  return storedUser
}

function assertAuthenticated(currentUser, users = null) {
  if (!currentUser || !currentUser._id) {
    throw createServiceError('Authentication is required.', 401)
  }
  if (Array.isArray(users)) {
    return resolveStoredActor(currentUser, users)
  }
  return currentUser
}

function assertManager(currentUser, users = null) {
  const actor = Array.isArray(users)
    ? resolveStoredActor(currentUser, users)
    : assertAuthenticated(currentUser)
  if (actor.role !== ROLES.MANAGER) {
    throw createServiceError(
      'Manager permissions are required for this operation.',
      403,
    )
  }
  return actor
}

function canUserViewProject(project, user) {
  if (!user || !project) return false
  if (user.role === ROLES.MANAGER) return true
  return Array.isArray(project.members) && project.members.includes(user._id)
}

function enrichProject(project, users, tasks) {
  const userMap = new Map(users.map((u) => [u._id, u]))
  const ownerDetails = userMap.get(project.owner) || null
  const memberDetails = (project.members || [])
    .map((id) => userMap.get(id))
    .filter(Boolean)

  const projectTasks = tasks.filter(
    (task) => task.project === project._id && !task.isDeleted,
  )
  const totalTasks = projectTasks.length
  const completedTasks = projectTasks.filter(
    (task) => task.status === TASK_STATUSES.DONE,
  ).length
  const openTasks = totalTasks - completedTasks
  const completionPercentage =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0

  // Per-member task assignment count within this project (helps managers evaluate staffing impact)
  const memberTaskCounts = {}
  for (const memberId of project.members || []) {
    memberTaskCounts[memberId] = 0
  }
  for (const task of projectTasks) {
    for (const assigneeId of task.assignees || []) {
      if (Object.hasOwn(memberTaskCounts, assigneeId)) {
        memberTaskCounts[assigneeId] += 1
      }
    }
  }

  return {
    ...project,
    status: project.isArchived ? 'Archived' : 'Active',
    memberCount: memberDetails.length,
    ownerDetails,
    memberDetails,
    memberTaskCounts,
    taskStats: {
      totalTasks,
      completedTasks,
      openTasks,
      completionPercentage,
    },
  }
}

function matchesProjectSearch(project, search) {
  const query = String(search || '')
    .trim()
    .toLowerCase()
  if (!query) return true
  return (
    project.name.toLowerCase().includes(query) ||
    project.key.toLowerCase().includes(query)
  )
}

/**
 * Project service.
 *
 * Future Day 2 Express REST API contracts:
 * - `GET    /api/projects?archived=false&search=`   -> `{ projects: ProjectDTO[] }`
 * - `GET    /api/projects?archived=true&search=`    -> `{ projects: ProjectDTO[] }` (manager only)
 * - `GET    /api/projects/:projectId`               -> `{ project: ProjectDTO }`
 * - `POST   /api/projects`                          -> `{ project: ProjectDTO }` (manager only)
 * - `PATCH  /api/projects/:projectId`               -> `{ project: ProjectDTO }` (manager only; key immutable)
 * - `POST   /api/projects/:projectId/members`       -> `{ project: ProjectDTO }` (manager only)
 * - `DELETE /api/projects/:projectId/members/:uid`  -> `{ project: ProjectDTO, unassignedTaskCount, affectedTaskKeys }` (manager only)
 * - `PATCH  /api/projects/:projectId/archive`       -> `{ project: ProjectDTO }` (manager only)
 * - `PATCH  /api/projects/:projectId/restore`       -> `{ project: ProjectDTO }` (manager only)
 *
 * Note: Mock permission checks enforce role rules independently of UI controls for Day 1 testing,
 * but client-side code is never a security boundary; real enforcement runs on Express in Day 2.
 */
export const projectService = {
  async getActiveProjects(currentUser, options = {}) {
    const search = options?.search || ''

    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get('/projects', {
        params: { archived: false, ...(search ? { search } : {}) },
      })
      return response.data.projects
    }

    await delay()
    assertAuthenticated(currentUser)

    const { projects, users, tasks } = mockStore.getState()
    const actor = assertAuthenticated(currentUser, users)
    return projects
      .filter(
        (project) =>
          !project.isArchived &&
          canUserViewProject(project, actor) &&
          matchesProjectSearch(project, search),
      )
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      )
      .map((project) => enrichProject(project, users, tasks))
  },

  async getArchivedProjects(currentUser, options = {}) {
    const search = options?.search || ''

    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get('/projects', {
        params: { archived: true, ...(search ? { search } : {}) },
      })
      return response.data.projects
    }

    await delay()
    const { projects, users, tasks } = mockStore.getState()
    assertManager(currentUser, users)

    return projects
      .filter(
        (project) =>
          project.isArchived && matchesProjectSearch(project, search),
      )
      .sort(
        (a, b) =>
          new Date(b.archivedAt || b.updatedAt).getTime() -
          new Date(a.archivedAt || a.updatedAt).getTime(),
      )
      .map((project) => enrichProject(project, users, tasks))
  },

  async getProjectById(projectId, currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get(`/projects/${projectId}`)
      return response.data.project
    }

    await delay()
    assertAuthenticated(currentUser)

    const { projects, users, tasks } = mockStore.getState()
    const actor = assertAuthenticated(currentUser, users)
    const project = projects.find((p) => p._id === projectId)
    if (!project) {
      return null
    }

    if (!canUserViewProject(project, actor)) {
      throw createServiceError(
        'You do not have permission to view this project.',
        403,
      )
    }

    return enrichProject(project, users, tasks)
  },

  async createProject(payload, currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.post('/projects', payload)
      return response.data.project
    }

    await delay()
    assertManager(currentUser)

    const trimmedName = String(payload?.name || '').trim()
    const normalizedKey = normalizeProjectKey(payload?.key)
    const trimmedDescription = String(payload?.description || '').trim()
    const ownerId = String(payload?.owner || '').trim()
    const rawMembers = Array.isArray(payload?.members) ? payload.members : []

    if (!trimmedName) {
      throw createServiceError('Project name is required.', 400)
    }
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      throw createServiceError(
        'Project name must be between 2 and 100 characters.',
        400,
      )
    }

    if (!normalizedKey) {
      throw createServiceError('Project key is required.', 400)
    }
    if (!PROJECT_KEY_PATTERN.test(normalizedKey)) {
      throw createServiceError(
        'Project key must be 2–6 uppercase letters/numbers and start with a letter (e.g., ACME).',
        400,
      )
    }

    if (!trimmedDescription) {
      throw createServiceError('Project description is required.', 400)
    }

    if (!ownerId) {
      throw createServiceError('Project owner is required.', 400)
    }

    return mockStore.transact((draft) => {
      assertManager(currentUser, draft.users)
      const duplicateKey = draft.projects.some(
        (p) => p.key.toUpperCase() === normalizedKey,
      )
      if (duplicateKey) {
        throw createServiceError(
          `Project key "${normalizedKey}" is already in use. Choose a unique key.`,
          409,
        )
      }

      const validUserIds = new Set(draft.users.map((u) => u._id))
      if (!validUserIds.has(ownerId)) {
        throw createServiceError('Selected project owner does not exist.', 400)
      }

      const memberSet = new Set([ownerId])
      for (const memberId of rawMembers) {
        const cleanId = String(memberId || '').trim()
        if (!cleanId || !validUserIds.has(cleanId)) {
          throw createServiceError(
            'One or more selected project members are invalid.',
            400,
          )
        }
        memberSet.add(cleanId)
      }

      const nowIso = new Date().toISOString()
      const newProject = {
        _id: generateMockObjectId(),
        key: normalizedKey,
        name: trimmedName,
        description: trimmedDescription,
        owner: ownerId,
        members: Array.from(memberSet),
        isArchived: false,
        archivedAt: null,
        taskSeq: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      }

      draft.projects.push(newProject)
      return enrichProject(newProject, draft.users, draft.tasks)
    })
  },

  async updateProject(projectId, payload, currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.patch(`/projects/${projectId}`, payload)
      return response.data.project
    }

    await delay()
    assertManager(currentUser)

    const trimmedName = String(payload?.name ?? '').trim()
    const trimmedDescription = String(payload?.description ?? '').trim()
    const nextOwnerId =
      payload?.owner !== undefined ? String(payload.owner || '').trim() : null

    if (!trimmedName) {
      throw createServiceError('Project name is required.', 400)
    }
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      throw createServiceError(
        'Project name must be between 2 and 100 characters.',
        400,
      )
    }
    if (!trimmedDescription) {
      throw createServiceError('Project description is required.', 400)
    }

    return mockStore.transact((draft) => {
      assertManager(currentUser, draft.users)
      const project = draft.projects.find((p) => p._id === projectId)
      if (!project) {
        throw createServiceError('Project not found.', 404)
      }

      if (project.isArchived) {
        throw createServiceError(
          'Archived projects are read-only. Restore the project before editing.',
          400,
        )
      }

      // Policy: project key is immutable after creation to preserve taskKey identifiers (e.g. FINX-1).
      if (
        payload?.key !== undefined &&
        normalizeProjectKey(payload.key) !== project.key
      ) {
        throw createServiceError(
          'Project key cannot be changed after creation because existing task identifiers depend on it.',
          400,
        )
      }

      if (nextOwnerId !== null) {
        if (!nextOwnerId) {
          throw createServiceError('Project owner is required.', 400)
        }
        const ownerExists = draft.users.some((u) => u._id === nextOwnerId)
        if (!ownerExists) {
          throw createServiceError('Selected project owner does not exist.', 400)
        }
        project.owner = nextOwnerId
        if (!project.members.includes(nextOwnerId)) {
          project.members.push(nextOwnerId)
        }
      }

      project.name = trimmedName
      project.description = trimmedDescription
      project.updatedAt = new Date().toISOString()

      return enrichProject(project, draft.users, draft.tasks)
    })
  },

  async addProjectMember(projectId, userId, currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.post(`/projects/${projectId}/members`, {
        userId,
      })
      return response.data.project
    }

    await delay()
    assertManager(currentUser)

    const cleanUserId = String(userId || '').trim()
    if (!cleanUserId) {
      throw createServiceError('User ID is required.', 400)
    }

    return mockStore.transact((draft) => {
      assertManager(currentUser, draft.users)
      const project = draft.projects.find((p) => p._id === projectId)
      if (!project) {
        throw createServiceError('Project not found.', 404)
      }
      if (project.isArchived) {
        throw createServiceError(
          'Archived projects are read-only. Restore the project before modifying members.',
          400,
        )
      }

      const targetUser = draft.users.find((u) => u._id === cleanUserId)
      if (!targetUser) {
        throw createServiceError('Selected user does not exist.', 400)
      }

      if (project.members.includes(cleanUserId)) {
        throw createServiceError(
          `${targetUser.name} is already a member of ${project.key}.`,
          409,
        )
      }

      project.members.push(cleanUserId)
      project.updatedAt = new Date().toISOString()

      return enrichProject(project, draft.users, draft.tasks)
    })
  },

  async removeProjectMember(projectId, userId, currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.delete(
        `/projects/${projectId}/members/${userId}`,
      )
      return response.data
    }

    await delay()
    assertManager(currentUser)

    const cleanUserId = String(userId || '').trim()
    if (!cleanUserId) {
      throw createServiceError('User ID is required.', 400)
    }

    return mockStore.transact((draft) => {
      assertManager(currentUser, draft.users)
      const project = draft.projects.find((p) => p._id === projectId)
      if (!project) {
        throw createServiceError('Project not found.', 404)
      }
      if (project.isArchived) {
        throw createServiceError(
          'Archived projects are read-only. Restore the project before modifying members.',
          400,
        )
      }

      if (!project.members.includes(cleanUserId)) {
        throw createServiceError(
          'User is not currently a member of this project.',
          400,
        )
      }

      if (project.owner === cleanUserId) {
        throw createServiceError(
          'Cannot remove the current project owner. Transfer project ownership in Edit Project first.',
          400,
        )
      }

      const nowIso = new Date().toISOString()
      project.members = project.members.filter((id) => id !== cleanUserId)
      project.updatedAt = nowIso

      // Cascade unassign removed member from every task in this project and append immutable events
      const affectedTaskKeys = []
      for (const task of draft.tasks) {
        if (
          task.project === projectId &&
          !task.isDeleted &&
          Array.isArray(task.assignees) &&
          task.assignees.includes(cleanUserId)
        ) {
          task.assignees = task.assignees.filter((id) => id !== cleanUserId)
          if (Array.isArray(task.alertDismissals)) {
            task.alertDismissals = task.alertDismissals.filter(
              (entry) => entry.user !== cleanUserId,
            )
          }
          task.updatedAt = nowIso
          affectedTaskKeys.push(task.taskKey)

          draft.taskEvents.push({
            _id: generateMockObjectId(),
            task: task._id,
            actor: currentUser._id,
            eventType: 'unassigned',
            field: 'assignees',
            oldValue: cleanUserId,
            newValue: null,
            commentBody: null,
            metadata: {
              reason: 'project_member_removed',
              projectId,
            },
            createdAt: nowIso,
          })
        }
      }

      return {
        project: enrichProject(project, draft.users, draft.tasks),
        unassignedTaskCount: affectedTaskKeys.length,
        affectedTaskKeys,
      }
    })
  },

  async archiveProject(projectId, currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.patch(`/projects/${projectId}/archive`)
      return response.data.project
    }

    await delay()
    assertManager(currentUser)

    return mockStore.transact((draft) => {
      assertManager(currentUser, draft.users)
      const project = draft.projects.find((p) => p._id === projectId)
      if (!project) {
        throw createServiceError('Project not found.', 404)
      }
      if (project.isArchived) {
        throw createServiceError('Project is already archived.', 400)
      }

      const nowIso = new Date().toISOString()
      project.isArchived = true
      project.archivedAt = nowIso
      project.updatedAt = nowIso

      return enrichProject(project, draft.users, draft.tasks)
    })
  },

  async restoreProject(projectId, currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.patch(`/projects/${projectId}/restore`)
      return response.data.project
    }

    await delay()
    assertManager(currentUser)

    return mockStore.transact((draft) => {
      assertManager(currentUser, draft.users)
      const project = draft.projects.find((p) => p._id === projectId)
      if (!project) {
        throw createServiceError('Project not found.', 404)
      }
      if (!project.isArchived) {
        throw createServiceError('Project is already active.', 400)
      }

      const nowIso = new Date().toISOString()
      project.isArchived = false
      project.archivedAt = null
      project.updatedAt = nowIso

      return enrichProject(project, draft.users, draft.tasks)
    })
  },
}
