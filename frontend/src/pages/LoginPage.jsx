import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  FlaskConical,
  Layers,
  ShieldCheck,
  UserCheck,
} from 'lucide-react'
import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import Button from '../components/common/Button.jsx'
import Input from '../components/common/Input.jsx'
import LoadingSpinner from '../components/common/LoadingSpinner.jsx'
import { APP_CONFIG } from '../constants/appConfig.js'
import { useAuth } from '../context/useAuth.js'
import { authService } from '../services/authService.js'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function LoginPage() {
  const { isAuthenticated, isInitializing, isMockMode, sessionError, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({ email: '', password: '' })
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (isInitializing) {
    return <LoadingSpinner fullScreen label="Checking session..." />
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />
  }

  const redirectTarget = location.state?.from?.pathname || '/dashboard'
  const demoShortcuts = authService.getDemoShortcuts()

  const validateFields = (emailVal, passwordVal) => {
    const nextErrors = { email: '', password: '' }
    const trimmedEmail = emailVal.trim()

    if (!trimmedEmail) {
      nextErrors.email = 'Email address is required.'
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      nextErrors.email = 'Enter a valid email address.'
    }

    if (!passwordVal) {
      nextErrors.password = 'Password is required.'
    }

    setFieldErrors(nextErrors)
    return !nextErrors.email && !nextErrors.password
  }

  const performSignIn = async (emailVal, passwordVal) => {
    setFormError('')
    if (!validateFields(emailVal, passwordVal)) {
      return
    }

    setIsSubmitting(true)
    try {
      await login({ email: emailVal, password: passwordVal })
      navigate(redirectTarget, { replace: true })
    } catch (error) {
      setFormError(
        error?.response?.data?.message ||
          error?.message ||
          'Unable to sign in. Please verify your credentials.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    await performSignIn(email, password)
  }

  const handleDemoShortcut = async (credential) => {
    setEmail(credential.email)
    setPassword(credential.demoPasscode)
    setFieldErrors({ email: '', password: '' })
    await performSignIn(credential.email, credential.demoPasscode)
  }

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-background lg:grid lg:grid-cols-12">
      {/* Mobile Compact Header */}
      <header className="lg:hidden bg-sidebar text-white px-5 py-4 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center shrink-0">
            <Layers className="h-4 w-4 text-white" aria-hidden="true" />
          </div>
          <div>
            <span className="block text-base font-semibold leading-none">
              {APP_CONFIG.name}
            </span>
            <span className="block text-xs text-slate-400 mt-1 leading-none">
              {APP_CONFIG.tagline}
            </span>
          </div>
        </div>
        {isMockMode && (
          <span className="rounded-full bg-slate-800 border border-slate-700 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
            Demo Mode
          </span>
        )}
      </header>

      {/* Desktop Left Dark Navy Branding Panel */}
      <section className="hidden lg:flex lg:col-span-5 bg-sidebar text-white p-12 flex-col justify-between border-r border-slate-800">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary flex items-center justify-center">
              <Layers className="h-5 w-5 text-white" aria-hidden="true" />
            </div>
            <div>
              <span className="block text-xl font-bold tracking-tight">
                {APP_CONFIG.name}
              </span>
              <span className="block text-xs text-slate-400 mt-0.5">
                {APP_CONFIG.tagline}
              </span>
            </div>
          </div>

          <div className="mt-14">
            <h1 className="text-3xl font-bold tracking-tight text-white leading-snug">
              One workspace for client projects, deadlines, and team workload.
            </h1>
            <p className="mt-4 text-sm text-slate-300 leading-relaxed">
              Replace scattered spreadsheets and chat status updates with
              structured project rosters, rule-driven task workflows, and an
              immutable audit timeline.
            </p>
          </div>

          <ul className="mt-10 space-y-4 text-sm text-slate-300">
            <li className="flex items-start gap-3">
              <CheckCircle2
                className="h-5 w-5 text-primary shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                Role-scoped visibility for portfolio managers and project
                members
              </span>
            </li>
            <li className="flex items-start gap-3">
              <CheckCircle2
                className="h-5 w-5 text-primary shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                Enforced task lifecycle transitions, blocker dependencies, and
                overdue alerts
              </span>
            </li>
            <li className="flex items-start gap-3">
              <CheckCircle2
                className="h-5 w-5 text-primary shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                Append-only history of field changes, assignments, and comments
              </span>
            </li>
          </ul>
        </div>

        {isMockMode && (
          <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-4 text-xs text-slate-300 leading-relaxed">
            <div className="flex items-center gap-2 font-semibold text-amber-300 mb-1">
              <FlaskConical className="h-4 w-4 shrink-0" aria-hidden="true" />
              Frontend Demo Mode Active
            </div>
            Day 1 uses isolated client-side mock authentication for UI
            evaluation. Server-enforced JWT authentication and RBAC run on the
            Express API in Day 2.
          </div>
        )}
      </section>

      {/* Right White Login Form Panel */}
      <main className="lg:col-span-7 bg-card flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-md">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Sign in to {APP_CONFIG.name}
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Enter your workspace email and password to continue.
            </p>
          </div>

          {(formError || sessionError) && (
            <div
              role="alert"
              className="mt-6 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-danger"
            >
              <AlertCircle
                className="h-4 w-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{formError || sessionError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            <Input
              id="login-email"
              label="Email address"
              type="email"
              name="email"
              autoComplete="email"
              placeholder="name@taskflow.demo"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                if (fieldErrors.email) {
                  setFieldErrors((prev) => ({ ...prev, email: '' }))
                }
              }}
              error={fieldErrors.email}
              disabled={isSubmitting}
              required
            />

            <Input
              id="login-password"
              label="Password"
              type={showPassword ? 'text' : 'password'}
              name="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: '' }))
                }
              }}
              error={fieldErrors.password}
              disabled={isSubmitting}
              required
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-primary cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              }
            />

            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                disabled={isSubmitting}
                className="w-full"
              >
                {isSubmitting ? (
                  <>
                    <LoadingSpinner size="sm" label="" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  'Sign In'
                )}
              </Button>
            </div>
          </form>

          {isMockMode && demoShortcuts.length > 0 && (
            <div className="mt-8 pt-6 border-t border-slate-200">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Demo Login Shortcuts
                </span>
                <span className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-0.5">
                  Mock Auth Only
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {demoShortcuts.map((cred) => {
                  const isManagerDemo = cred.email.startsWith('manager@')
                  return (
                    <button
                      key={cred.email}
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleDemoShortcut(cred)}
                      className="flex flex-col items-start rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-left transition-colors hover:border-primary hover:bg-indigo-50/40 focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50 cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                        {isManagerDemo ? (
                          <ShieldCheck
                            className="h-3.5 w-3.5 text-primary shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <UserCheck
                            className="h-3.5 w-3.5 text-success shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        {isManagerDemo ? 'Manager Demo' : 'Member Demo'}
                      </span>
                      <span className="mt-1 text-xs text-slate-500 truncate w-full">
                        {cred.email}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
