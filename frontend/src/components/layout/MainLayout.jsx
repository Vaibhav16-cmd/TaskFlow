import { useCallback, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/useAuth.js'
import { alertService } from '../../services/alertService.js'
import Navbar from './Navbar.jsx'
import Sidebar from './Sidebar.jsx'

export default function MainLayout() {
  const { user } = useAuth()
  const location = useLocation()
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [overdueAlertCount, setOverdueAlertCount] = useState(0)

  const refreshAlertCount = useCallback(async () => {
    if (!user) return
    try {
      const result = await alertService.getOverdueAlerts(user)
      setOverdueAlertCount(result.activeCount)
    } catch {
      setOverdueAlertCount(0)
    }
  }, [user])

  useEffect(() => {
    if (!user) return undefined
    let isMounted = true

    alertService
      .getOverdueAlerts(user)
      .then((result) => {
        if (isMounted) {
          setOverdueAlertCount(result.activeCount)
        }
      })
      .catch(() => {
        if (isMounted) {
          setOverdueAlertCount(0)
        }
      })

    return () => {
      isMounted = false
    }
  }, [user, location.pathname])

  const handleCloseMobileMenu = useCallback(() => {
    setIsMobileMenuOpen(false)
  }, [])

  const handleOpenMobileMenu = useCallback(() => {
    setIsMobileMenuOpen(true)
  }, [])

  const displayedAlertCount = user ? overdueAlertCount : 0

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
