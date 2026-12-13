import apiClient, { getAccessToken, setAccessToken } from './apiClient.js'
import { APP_CONFIG } from '../constants/appConfig.js'
import { MOCK_DEMO_CREDENTIALS } from '../mocks/mockData.js'
import { mockStore } from '../mocks/mockStore.js'

const MOCK_SESSION_KEY = 'taskflow_mock_session'
let authRequest = 0

const delay = (ms = 220) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Authentication service.
 * Separates Day 1 demo mock authentication from Day 2 real Express JWT authentication.
 * Note: Mock authentication is strictly for frontend demonstration and is not a security boundary.
 */
export const authService = {
  async login({ email, password }) {
    const normalizedEmail = String(email || '').trim().toLowerCase()
    const rawPassword = String(password || '')

    if (!normalizedEmail || !rawPassword) {
      throw new Error('Email and password are required.')
    }

    const attempt = ++authRequest
    if (!APP_CONFIG.useMockApi) {
      const response = await apiClient.post('/auth/login', {
        email: normalizedEmail,
        password: rawPassword,
      }, { skipAuth: true })
      const { token, user } = response.data
      if (attempt !== authRequest) throw new Error('This sign-in request was superseded.')
      if (!token || !user?._id) throw new Error('The server returned an incomplete session.')
      setAccessToken(token)
      return { user, isMockSession: false }
    }

    // Day 1 Mock Demo Mode
    await delay(220)
    if (attempt !== authRequest) throw new Error('This sign-in request was superseded.')
    const matchedCredential = MOCK_DEMO_CREDENTIALS.find(
      (cred) =>
        cred.email.toLowerCase() === normalizedEmail &&
        cred.demoPasscode === rawPassword,
    )

    if (!matchedCredential) {
      throw new Error(
        'Invalid email or password. Use your assigned credentials or one of the demo shortcuts below.',
      )
    }

    const { users } = mockStore.getState()
    const user = users.find((u) => u._id === matchedCredential.userId)
    if (!user) {
      throw new Error('Demo user record could not be resolved.')
    }

    // Store an explicit mock-demo marker (never a fake JWT).
    localStorage.setItem(
      MOCK_SESSION_KEY,
      JSON.stringify({
        mode: 'mock-demo',
        userId: user._id,
      }),
    )

    return { user: { ...user }, isMockSession: true }
  },

  async restoreSession() {
    if (!APP_CONFIG.useMockApi) {
      const attempt = authRequest
      const token = getAccessToken()
      if (!token) {
        return null
      }
      // Real backend mode: verify token with backend; do not fall back to mock users.
      const response = await apiClient.get('/auth/me')
      if (attempt !== authRequest || getAccessToken() !== token) return null
      return { user: response.data.user, isMockSession: false }
    }

    const rawSession = localStorage.getItem(MOCK_SESSION_KEY)
    if (!rawSession) {
      return null
    }

    try {
      const parsed = JSON.parse(rawSession)
      if (parsed?.mode !== 'mock-demo' || !parsed?.userId) {
        localStorage.removeItem(MOCK_SESSION_KEY)
        return null
      }

      const { users } = mockStore.getState()
      const user = users.find((u) => u._id === parsed.userId)
      if (!user) {
        localStorage.removeItem(MOCK_SESSION_KEY)
        return null
      }

      return { user: { ...user }, isMockSession: true }
    } catch {
      localStorage.removeItem(MOCK_SESSION_KEY)
      return null
    }
  },

  async logout() {
    ++authRequest
    if (!APP_CONFIG.useMockApi) {
      setAccessToken(null)
      return
    }
    localStorage.removeItem(MOCK_SESSION_KEY)
  },

  getDemoShortcuts() {
    if (!APP_CONFIG.useMockApi) {
      return []
    }
    const managerCred = MOCK_DEMO_CREDENTIALS.find(
      (c) => c.email === 'manager@taskflow.demo',
    )
    const memberCred = MOCK_DEMO_CREDENTIALS.find(
      (c) => c.email === 'member@taskflow.demo',
    )
    return [managerCred, memberCred].filter(Boolean)
  },
}
