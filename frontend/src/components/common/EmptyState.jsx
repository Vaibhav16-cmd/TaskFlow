export default function EmptyState({
  icon: Icon,
  title,
  description,
  action = null,
}) {
  return (
    <div className="bg-card rounded-xl border border-slate-200 p-8 sm:p-10 text-center">
      {Icon && (
        <div className="mx-auto mb-4 h-11 w-11 rounded-lg bg-indigo-50 text-primary flex items-center justify-center">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      )}
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      {description && (
        <p className="mt-1.5 max-w-md mx-auto text-sm text-slate-500 leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  )
}
