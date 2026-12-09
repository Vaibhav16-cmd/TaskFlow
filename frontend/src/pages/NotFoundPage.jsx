import { Compass } from 'lucide-react'
import { Link } from 'react-router-dom'
import Button from '../components/common/Button.jsx'
import { useAuth } from '../context/useAuth.js'

export default function NotFoundPage() {
  const { isAuthenticated } = useAuth()
  const fallbackRoute = isAuthenticated ? '/dashboard' : '/login'
  const fallbackLabel = isAuthenticated ? 'Back to Dashboard' : 'Go to Sign In'

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-card rounded-xl border border-slate-200 p-8 text-center">
        <div className="mx-auto mb-4 h-12 w-12 rounded-xl bg-indigo-50 text-primary flex items-center justify-center">
          <Compass className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          404 Error
        </p>
        <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-slate-500 leading-relaxed">
          The route you requested does not exist in TaskFlow. Check the address
          or return to your workspace.
        </p>
        <div className="mt-6 flex justify-center">
          <Link to={fallbackRoute}>
            <Button variant="primary">{fallbackLabel}</Button>
          </Link>
        </div>
      </div>
    </div>
  )
}
