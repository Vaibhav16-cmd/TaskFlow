import apiClient from './apiClient.js'
import { APP_CONFIG } from '../constants/appConfig.js'
import { ROLES } from '../constants/taskConstants.js'
import {
  MOCK_PROJECTS,
  MOCK_TASKS,
  MOCK_TASK_EVENTS,
  MOCK_USERS,
} from '../mocks/mockData.js'
import { computeDashboardAnalytics } from '../utils/dashboardAnalytics.js'

const delay = (ms = 140) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Dashboard analytics service.
 *
 * Response shape matches planned Day 2 `GET /api/dashboard`:
 * {
 *   meta: { generatedAt, timezone, weekConvention, currentWeekRange, visibleProjectCount, totalVisibleTasks, totalEightWeekCompletions },
 *   kpis: { openTasks, overdueTasks, dueThisWeek, completedThisWeek },
 *   statusBreakdown: [{ status, count, color, percentage }],
 *   assigneeWorkload: [{ assigneeId, name, role, avatarColor, openTasks, isUnassigned }],
 *   weeklyCompletions: [{ weekKey, weekLabel, weekRange, completions, isCurrentWeek }]
 * }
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

    // 1. Exclude archived projects and enforce role-based project visibility
    const visibleActiveProjects = MOCK_PROJECTS.filter((project) => {
      if (project.isArchived) return false
      if (currentUser.role === ROLES.MANAGER) return true
      return project.members.includes(currentUser._id)
    })

    const visibleProjectIds = new Set(
      visibleActiveProjects.map((project) => project._id),
    )

    // 2. Restrict tasks strictly to visible active projects
    const visibleActiveTasks = MOCK_TASKS.filter((task) =>
      visibleProjectIds.has(task.project),
    )

    // 3. Aggregate KPIs and chart series via pure analytics helper
    return computeDashboardAnalytics({
      projects: visibleActiveProjects,
      tasks: visibleActiveTasks,
      users: MOCK_USERS,
      taskEvents: MOCK_TASK_EVENTS,
      referenceDate: new Date(),
    })
  },
}
