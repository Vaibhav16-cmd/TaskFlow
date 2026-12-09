import apiClient from './apiClient.js'
import { APP_CONFIG } from '../constants/appConfig.js'
import { TASK_STATUSES } from '../constants/taskConstants.js'
import { taskService } from './taskService.js'

/**
 * Overdue alert service (Phase 2 read interface).
 * Applies approved business rules:
 * 1. Archived projects and their tasks are excluded.
 * 2. Managers see overdue tasks across all active projects; members see overdue tasks in active projects they belong to.
 * 3. Active sidebar badge counts overdue unfinished tasks not dismissed by the current user.
 */
export const alertService = {
  async getOverdueAlerts(currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get('/alerts/overdue')
      return response.data
    }

    if (!currentUser) {
      return { alerts: [], activeCount: 0, totalOverdueCount: 0 }
    }

    const visibleActiveTasks = await taskService.getVisibleActiveTasks(currentUser)
    const nowMs = Date.now()

    const overdueTasks = visibleActiveTasks
      .filter((task) => {
        if (task.status === TASK_STATUSES.DONE) return false
        if (!task.dueDate) return false
        return new Date(task.dueDate).getTime() < nowMs
      })
      .map((task) => {
        const isAssignedToCurrentUser = task.assignees.includes(currentUser._id)
        const isDismissedByCurrentUser =
          isAssignedToCurrentUser &&
          Array.isArray(task.alertDismissals) &&
          task.alertDismissals.some((entry) => entry.user === currentUser._id)

        return {
          ...task,
          isAssignedToCurrentUser,
          isDismissedByCurrentUser,
        }
      })

    const activeAlerts = overdueTasks.filter(
      (task) => !task.isDismissedByCurrentUser,
    )

    return {
      alerts: overdueTasks,
      activeCount: activeAlerts.length,
      totalOverdueCount: overdueTasks.length,
    }
  },
}
