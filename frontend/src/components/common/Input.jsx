export default function Input({
  id,
  label,
  type = 'text',
  error = '',
  helperText = '',
  rightElement = null,
  className = '',
  required = false,
  ...props
}) {
  const errorId = error && id ? `${id}-error` : undefined
  const helperId = !error && helperText && id ? `${id}-helper` : undefined

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={id}
          className="block text-sm font-medium text-slate-700 mb-1.5"
        >
          {label}
          {required && <span className="text-danger ml-0.5">*</span>}
        </label>
      )}

      <div className="relative">
        <input
          id={id}
          type={type}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={errorId || helperId}
          className={`block w-full rounded-lg border bg-card px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 ${
            rightElement ? 'pr-11' : ''
          } ${
            error
              ? 'border-danger focus:border-danger focus:ring-danger/20'
              : 'border-slate-300 focus:border-primary focus:ring-primary/20'
          } disabled:bg-slate-50 disabled:text-slate-500 ${className}`}
          {...props}
        />

        {rightElement && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-2.5">
            {rightElement}
          </div>
        )}
      </div>

      {error && (
        <p id={errorId} className="mt-1.5 text-xs font-medium text-danger">
          {error}
        </p>
      )}

      {!error && helperText && (
        <p id={helperId} className="mt-1.5 text-xs text-slate-500">
          {helperText}
        </p>
      )}
    </div>
  )
}
