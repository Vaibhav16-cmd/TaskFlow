import apiClient from './apiClient.js'
import { APP_CONFIG } from '../constants/appConfig.js'
import { mockStore } from '../mocks/mockStore.js'

const delay = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * User directory service.
 * Future real API contract: `GET /api/users` -> `{ users: UserDTO[] }`
 * Used by manager project creation, ownership transfer, and membership management modals.
 */
export const userService = {
  async getUsers(currentUser) {
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.get('/users')
      return response.data.users
    }

    await delay()
    if (!currentUser) {
      throw new Error('Authentication is required to list workspace users.')
    }

    const { users } = mockStore.getState()
    return [...users].sort((a, b) => a.name.localeCompare(b.name))
  },
}
