const SIZE_CLASSES = {
  sm: 'h-4 w-4 border-2',
  md: 'h-6 w-6 border-2',
  lg: 'h-9 w-9 border-3',
}

export default function LoadingSpinner({
  size = 'md',
  label = 'Loading...',
  fullScreen = false,
}) {
  const spinnerSize = SIZE_CLASSES[size] || SIZE_CLASSES.md

  const content = (
    <div
      role="status"
      aria-live="polite"
      className="inline-flex flex-col items-center justify-center gap-2.5"
    >
      <span
        aria-hidden="true"
        className={`${spinnerSize} rounded-full border-slate-200 border-t-primary animate-spin`}
      />
      {label && <span className="text-sm font-medium text-slate-600">{label}</span>}
    </div>
  )

  if (fullScreen) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        {content}
      </div>
    )
  }

  return content
}
