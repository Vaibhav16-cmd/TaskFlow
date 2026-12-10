import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { ToastContext } from './useToast.js'

let toastSeq = 0

const VARIANT_STYLES = {
  success: {
    border: 'border-green-200 bg-card',
    icon: CheckCircle2,
    iconColor: 'text-success',
  },
  error: {
    border: 'border-red-200 bg-card',
    icon: AlertCircle,
    iconColor: 'text-danger',
  },
  info: {
    border: 'border-indigo-200 bg-card',
    icon: Info,
    iconColor: 'text-primary',
  },
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const showToast = useCallback(
    ({ title, message = '', variant = 'info', durationMs = 4500 }) => {
      toastSeq += 1
      const id = `toast-${toastSeq}`
      setToasts((prev) => [...prev, { id, title, message, variant }])

      if (durationMs > 0) {
        setTimeout(() => {
          setToasts((prev) => prev.filter((item) => item.id !== id))
        }, durationMs)
      }
      return id
    },
    [],
  )

  const value = useMemo(
    () => ({
      showToast,
      dismissToast,
      success: (title, message = '') =>
        showToast({ title, message, variant: 'success' }),
      error: (title, message = '') =>
        showToast({ title, message, variant: 'error' }),
      info: (title, message = '') =>
        showToast({ title, message, variant: 'info' }),
    }),
    [showToast, dismissToast],
  )

  return (
    <ToastContext.Provider value={value}>
      {children}

      <div
        aria-live="polite"
        aria-atomic="false"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
      >
        {toasts.map((item) => {
          const style = VARIANT_STYLES[item.variant] || VARIANT_STYLES.info
          const Icon = style.icon
          return (
            <div
              key={item.id}
              role="status"
              className={`pointer-events-auto rounded-xl border shadow-md p-4 flex items-start gap-3 ${style.border}`}
            >
              <Icon
                className={`h-5 w-5 shrink-0 mt-0.5 ${style.iconColor}`}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900">
                  {item.title}
                </p>
                {item.message && (
                  <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
                    {item.message}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(item.id)}
                aria-label="Dismiss notification"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
