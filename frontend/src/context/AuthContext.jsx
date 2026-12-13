import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { APP_CONFIG } from '../constants/appConfig.js'
import { ROLES } from '../constants/taskConstants.js'
import { subscribeToSessionExpiry } from '../services/apiClient.js'
import { authService } from '../services/authService.js'
import { AuthContext } from './useAuth.js'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [isInitializing, setIsInitializing] = useState(true)
  const [sessionError, setSessionError] = useState('')
  const operation = useRef(0)

  useEffect(() => {
    let isMounted = true
    let expiredWhileRestoring = false
    const attempt = operation.current
    const unsubscribe = subscribeToSessionExpiry((error) => {
      expiredWhileRestoring = true
      setUser(null)
      setSessionError(error.message)
    })

    const hydrate = async () => {
      try {
        const session = await authService.restoreSession()
        if (isMounted && !expiredWhileRestoring && operation.current === attempt) {
          setUser(session?.user || null)
        }
      } catch (error) {
        if (isMounted && operation.current === attempt) {
          setUser(null)
          setSessionError(error.message || 'Unable to restore your session.')
        }
      } finally {
        if (isMounted) {
          setIsInitializing(false)
        }
      }
    }

    hydrate()

    return () => {
      isMounted = false
      unsubscribe()
    }
  }, [])

  const login = useCallback(async ({ email, password }) => {
    const attempt = ++operation.current
    setSessionError('')
    const result = await authService.login({ email, password })
    if (attempt === operation.current) setUser(result.user)
    return result.user
  }, [])

  const logout = useCallback(async () => {
    ++operation.current
    setUser(null)
    setSessionError('')
    await authService.logout()
  }, [])

  const value = useMemo(
    () => ({
      user,
      isInitializing,
      sessionError,
      isAuthenticated: Boolean(user),
      isManager: user?.role === ROLES.MANAGER,
      isMember: user?.role === ROLES.MEMBER,
      isMockMode: APP_CONFIG.useMockApi,
      login,
      logout,
    }),
    [user, isInitializing, sessionError, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
