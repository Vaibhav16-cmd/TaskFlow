import apiClient from './apiClient.js'
import { APP_CONFIG } from '../constants/appConfig.js'
import { ROLES } from '../constants/taskConstants.js'
import { mockStore } from '../mocks/mockStore.js'

const delay = (ms = 100) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Task service (Phase 2–4 read interfaces backed by shared `mockStore`).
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

    const { projects, tasks, users } = mockStore.getState()
    const userMap = new Map(users.map((u) => [u._id, u]))

    const visibleActiveProjectMap = new Map(
      projects
        .filter((project) => {
          if (project.isArchived) return false
          if (currentUser.role === ROLES.MANAGER) return true
          return project.members.includes(currentUser._id)
        })
        .map((project) => [project._id, project]),
    )

    return tasks
      .filter((task) => visibleActiveProjectMap.has(task.project))
      .map((task) => ({
        ...task,
        projectDetails: visibleActiveProjectMap.get(task.project),
        assigneeDetails: (task.assignees || [])
          .map((id) => userMap.get(id))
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
      (task.assignees || []).includes(currentUser?._id),
    )
  },

  async getProjectTasks(projectId, currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get(`/projects/${projectId}/tasks`)
      return response.data.tasks
    }

    await delay()
    if (!currentUser) {
      const err = new Error('Authentication is required.')
      err.status = 401
      throw err
    }

    const { projects, tasks, users } = mockStore.getState()
    const project = projects.find((p) => p._id === projectId)
    if (!project) {
      return []
    }

    const hasAccess =
      currentUser.role === ROLES.MANAGER ||
      project.members.includes(currentUser._id)

    if (!hasAccess) {
      const err = new Error('You do not have permission to view tasks in this project.')
      err.status = 403
      throw err
    }

    const userMap = new Map(users.map((u) => [u._id, u]))
    const projectTasks = tasks.filter((t) => t.project === projectId)
    const projectTaskMap = new Map(projectTasks.map((t) => [t._id, t]))

    return projectTasks.map((task) => ({
      ...task,
      projectDetails: project,
      assigneeDetails: (task.assignees || [])
        .map((id) => userMap.get(id))
        .filter(Boolean),
      blockerDetails: (task.blockedBy || [])
        .map((blockerId) => projectTaskMap.get(blockerId))
        .filter(Boolean)
        .map((b) => ({
          _id: b._id,
          taskKey: b.taskKey,
          title: b.title,
          status: b.status,
        })),
    }))
  },

  async getTaskById(taskId, currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get(`/tasks/${taskId}`)
      return response.data.task
    }

    await delay()
    if (!currentUser) return null

    const { projects, tasks, users } = mockStore.getState()
    const task = tasks.find((t) => t._id === taskId)
    if (!task) return null

    const project = projects.find((p) => p._id === task.project)
    if (!project) return null

    const hasAccess =
      currentUser.role === ROLES.MANAGER ||
      project.members.includes(currentUser._id)

    if (!hasAccess) return null

    const userMap = new Map(users.map((u) => [u._id, u]))

    return {
      ...task,
      projectDetails: project,
      assigneeDetails: (task.assignees || [])
        .map((id) => userMap.get(id))
        .filter(Boolean),
    }
  },

  async getTaskEvents(taskId, currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get(`/tasks/${taskId}/events`)
      return response.data.events
    }

    await delay(60)
    const task = await this.getTaskById(taskId, currentUser)
    if (!task) return []

    const { taskEvents, users } = mockStore.getState()
    const userMap = new Map(users.map((u) => [u._id, u]))

    return taskEvents
      .filter((event) => event.task === taskId)
      .sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      )
      .map((event) => ({
        ...event,
        actorDetails: userMap.get(event.actor) || null,
      }))
  },
}
