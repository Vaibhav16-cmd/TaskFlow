import apiClient from './apiClient.js'
import { APP_CONFIG } from '../constants/appConfig.js'
import { ROLES } from '../constants/taskConstants.js'
import { MOCK_PROJECTS, MOCK_USERS } from '../mocks/mockData.js'

const delay = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms))

const canUserViewProject = (project, user) => {
  if (!user) return false
  if (user.role === ROLES.MANAGER) return true
  return project.members.includes(user._id)
}

const populateProjectSummary = (project) => {
  const ownerUser = MOCK_USERS.find((u) => u._id === project.owner) || null
  const memberUsers = project.members
    .map((id) => MOCK_USERS.find((u) => u._id === id))
    .filter(Boolean)

  return {
    ...project,
    ownerDetails: ownerUser,
    memberDetails: memberUsers,
  }
}

/**
 * Project service (Phase 2 read interfaces).
 * Mock visibility rules simulate backend scoping; authoritative enforcement lives on Express in Day 2.
 */
export const projectService = {
  async getActiveProjects(currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get('/projects', {
        params: { archived: false },
      })
      return response.data.projects
    }

    await delay()
    return MOCK_PROJECTS.filter(
      (project) => !project.isArchived && canUserViewProject(project, currentUser),
    ).map(populateProjectSummary)
  },

  async getArchivedProjects(currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get('/projects', {
        params: { archived: true },
      })
      return response.data.projects
    }

    await delay()
    if (!currentUser || currentUser.role !== ROLES.MANAGER) {
      throw new Error('Manager permissions are required to list archived projects.')
    }

    return MOCK_PROJECTS.filter((project) => project.isArchived).map(
      populateProjectSummary,
    )
  },

  async getProjectById(projectId, currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get(`/projects/${projectId}`)
      return response.data.project
    }

    await delay()
    const project = MOCK_PROJECTS.find((p) => p._id === projectId)
    if (!project || !canUserViewProject(project, currentUser)) {
      return null
    }
    return populateProjectSummary(project)
  },
}
