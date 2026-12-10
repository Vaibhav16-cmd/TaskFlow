import apiClient from './apiClient.js'
import { APP_CONFIG } from '../constants/appConfig.js'
import { ROLES } from '../constants/taskConstants.js'
import { mockStore } from '../mocks/mockStore.js'
import { computeDashboardAnalytics } from '../utils/dashboardAnalytics.js'

const delay = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Dashboard analytics service (backed by shared stateful `mockStore` in demo mode).
 *
 * When `APP_CONFIG.useMockApi === false`, calls Express `GET /api/dashboard` directly without
 * falling back to mock fixtures if the backend is unavailable.
 */
export const dashboardService = {
  async getDashboardAnalytics(currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get('/dashboard')
      return response.data
    }

    await delay()

    if (!currentUser) {
      throw new Error('Authentication is required to load dashboard analytics.')
    }

    const { projects, tasks, taskEvents, users } = mockStore.getState()
    const storedActor = users.find((u) => u._id === currentUser._id)
    if (!storedActor) {
      throw new Error('Authenticated user record not found.')
    }

    // 1. Exclude archived projects and enforce role-based project visibility
    const visibleActiveProjects = projects.filter((project) => {
      if (project.isArchived) return false
      if (storedActor.role === ROLES.MANAGER) return true
      return project.members.includes(storedActor._id)
    })

    const visibleProjectIds = new Set(
      visibleActiveProjects.map((project) => project._id),
    )

    // 2. Restrict active tasks to visible active projects (excluding soft-deleted tasks),
    // while retaining historical active-project task IDs so past completion events are preserved.
    const allActiveProjectTasks = tasks.filter((task) =>
      visibleProjectIds.has(task.project),
    )
    const visibleActiveTasks = allActiveProjectTasks.filter(
      (task) => !task.isDeleted,
    )
    const completionTaskIds = allActiveProjectTasks.map((task) => task._id)

    // 3. Aggregate KPIs and chart series via pure analytics helper
    return computeDashboardAnalytics({
      projects: visibleActiveProjects,
      tasks: visibleActiveTasks,
      completionTaskIds,
      users,
      taskEvents,
      referenceDate: new Date(),
    })
  },
}
