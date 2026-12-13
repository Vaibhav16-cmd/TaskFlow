import axios from 'axios'
import { APP_CONFIG } from '../constants/appConfig.js'

const TOKEN_KEY = 'taskflow_token'
const sessionExpiredListeners = new Set()

export function getAccessToken() {
  return globalThis.localStorage?.getItem(TOKEN_KEY) ?? null
}

export function setAccessToken(token) {
  if (token) {
    globalThis.localStorage?.setItem(TOKEN_KEY, token)
  } else {
    globalThis.localStorage?.removeItem(TOKEN_KEY)
  }
}

export function subscribeToSessionExpiry(listener) {
  sessionExpiredListeners.add(listener)
  return () => sessionExpiredListeners.delete(listener)
}

const apiClient = axios.create({ baseURL: APP_CONFIG.apiBaseUrl })

apiClient.interceptors.request.use((config) => {
  const token = config.skipAuth ? null : getAccessToken()
  if (token) config.headers.set('Authorization', 'Bearer ' + token)
  return config
})

async function readErrorBody(data) {
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    data = await data.text()
  }
  if (typeof data !== 'string') return data
  try {
    return JSON.parse(data)
  } catch {
    return null
  }
}

apiClient.interceptors.response.use(undefined, async (error) => {
  if (axios.isCancel(error)) throw error

  const status = error.response?.status
  const requestToken = error.config?.headers?.get('Authorization')
  const data = await readErrorBody(error.response?.data)
  const code = data?.error?.code || (status ? 'HTTP_ERROR' : error.code || 'NETWORK_ERROR')
  const message = data?.error?.message || data?.message || (status
    ? 'The server could not complete the request (HTTP ' + status + ').'
    : 'Unable to reach TaskFlow. Check your connection and try again.')
  const failure = Object.assign(new Error(message), {
    status,
    code,
    details: data?.error?.details,
  })

  const currentToken = getAccessToken()
  if (status === 401 && currentToken && requestToken === 'Bearer ' + currentToken) {
    setAccessToken(null)
    for (const listener of sessionExpiredListeners) listener(failure)
  }
  throw failure
})

export default apiClient
