import { ShieldAlert } from 'lucide-react'
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/useAuth.js'
import Button from './Button.jsx'
import LoadingSpinner from './LoadingSpinner.jsx'

export default function ProtectedRoute({ allowedRoles = null, children = null }) {
  const { user, isAuthenticated, isInitializing } = useAuth()
  const location = useLocation()

  if (isInitializing) {
    return <LoadingSpinner fullScreen label="Restoring session..." />
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (
    Array.isArray(allowedRoles) &&
    allowedRoles.length > 0 &&
    !allowedRoles.includes(user?.role)
  ) {
    return (
      <div className="max-w-lg mx-auto my-8 bg-card rounded-xl border border-slate-200 p-8 text-center">
        <div className="mx-auto mb-4 h-11 w-11 rounded-lg bg-red-50 text-danger flex items-center justify-center">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-semibold text-slate-900">
          Manager Access Required
        </h2>
        <p className="mt-2 text-sm text-slate-500 leading-relaxed">
          Your current account ({user?.role}) does not have permission to view
          this section. Authoritative role enforcement will also be validated on
          the Express API server.
        </p>
        <div className="mt-6 flex justify-center">
          <Link to="/dashboard">
            <Button variant="primary">Return to Dashboard</Button>
          </Link>
        </div>
      </div>
    )
  }

  return children || <Outlet />
}
