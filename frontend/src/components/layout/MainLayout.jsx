import { useCallback, useEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/useAuth.js'
import { alertService } from '../../services/alertService.js'
import Navbar from './Navbar.jsx'
import Sidebar from './Sidebar.jsx'

export default function MainLayout() {
  const { user } = useAuth()
  const location = useLocation()
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [badge, setBadge] = useState(null)
  const badgeRequest = useRef(0)

  const refreshAlertCount = useCallback((signal) => {
    if (!user) return Promise.resolve()
    const request = ++badgeRequest.current
    return alertService.getOverdueAlerts(user, { signal })
      .then(({ activeCount }) => {
        if (!signal?.aborted && request === badgeRequest.current) {
          setBadge({ userId: user._id, activeCount })
        }
      })
      .catch(() => {
        // Keep the last server count until the next successful refresh.
      })
  }, [user])

  useEffect(() => {
    const controller = new AbortController()
    refreshAlertCount(controller.signal)
    return () => controller.abort()
  }, [refreshAlertCount, location.pathname])

  const handleCloseMobileMenu = useCallback(() => {
    setIsMobileMenuOpen(false)
  }, [])

  const handleOpenMobileMenu = useCallback(() => {
    setIsMobileMenuOpen(true)
  }, [])

  const displayedAlertCount = user && badge?.userId === user._id ? badge.activeCount : 0

  return (
    <div className="min-h-screen bg-background flex overflow-x-hidden">
      <Sidebar
        isOpen={isMobileMenuOpen}
        onClose={handleCloseMobileMenu}
        overdueAlertCount={displayedAlertCount}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Navbar onOpenMobileMenu={handleOpenMobileMenu} />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet
            context={{
              overdueAlertCount: displayedAlertCount,
              refreshAlertCount,
            }}
          />
        </main>
      </div>
    </div>
  )
}
