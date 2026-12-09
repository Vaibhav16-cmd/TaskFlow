const VARIANT_CLASSES = {
  primary:
    'bg-primary text-white hover:bg-primary-hover focus-visible:outline-primary',
  secondary:
    'bg-card text-slate-700 border border-slate-300 hover:bg-slate-50 focus-visible:outline-slate-400',
  danger:
    'bg-danger text-white hover:opacity-90 focus-visible:outline-danger',
}

export default function Button({
  children,
  variant = 'primary',
  type = 'button',
  className = '',
  ...props
}) {
  const variantStyle = VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${variantStyle} ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}
