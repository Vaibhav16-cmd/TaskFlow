import apiClient from './apiClient.js'
import { APP_CONFIG } from '../constants/appConfig.js'
import { ROLES } from '../constants/taskConstants.js'
import { MOCK_PROJECTS, MOCK_TASKS, MOCK_USERS } from '../mocks/mockData.js'

const delay = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Task service (Phase 2 read interfaces).
 * Excludes archived projects from default views and scopes members to projects they belong to.
 * Real query filtering, pagination, and authorization will be enforced on Express in Day 2.
 */
export const taskService = {
  async getVisibleActiveTasks(currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get('/tasks')
      return response.data.tasks
    }

    await delay()
    if (!currentUser) return []

    const visibleActiveProjectMap = new Map(
      MOCK_PROJECTS.filter((project) => {
        if (project.isArchived) return false
        if (currentUser.role === ROLES.MANAGER) return true
        return project.members.includes(currentUser._id)
      }).map((project) => [project._id, project]),
    )

    return MOCK_TASKS.filter((task) =>
      visibleActiveProjectMap.has(task.project),
    ).map((task) => ({
      ...task,
      projectDetails: visibleActiveProjectMap.get(task.project),
      assigneeDetails: task.assignees
        .map((id) => MOCK_USERS.find((u) => u._id === id))
        .filter(Boolean),
    }))
  },

  async getMyActiveTasks(currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get('/tasks/my')
      return response.data.tasks
    }

    const visibleTasks = await this.getVisibleActiveTasks(currentUser)
    return visibleTasks.filter((task) =>
      task.assignees.includes(currentUser?._id),
    )
  },

  async getTaskById(taskId, currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get(`/tasks/${taskId}`)
      return response.data.task
    }

    await delay()
    if (!currentUser) return null

    const task = MOCK_TASKS.find((t) => t._id === taskId)
    if (!task) return null

    const project = MOCK_PROJECTS.find((p) => p._id === task.project)
    if (!project) return null

    const hasAccess =
      currentUser.role === ROLES.MANAGER ||
      project.members.includes(currentUser._id)

    if (!hasAccess) return null

    return {
      ...task,
      projectDetails: project,
      assigneeDetails: task.assignees
        .map((id) => MOCK_USERS.find((u) => u._id === id))
        .filter(Boolean),
    }
  },
}
