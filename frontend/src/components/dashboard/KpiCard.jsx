const TONE_STYLES = {
  primary: {
    iconWrap: 'bg-indigo-50 text-primary border-indigo-100',
    valueText: 'text-slate-900',
  },
  danger: {
    iconWrap: 'bg-red-50 text-danger border-red-100',
    valueText: 'text-danger',
  },
  warning: {
    iconWrap: 'bg-amber-50 text-amber-700 border-amber-100',
    valueText: 'text-slate-900',
  },
  success: {
    iconWrap: 'bg-green-50 text-success border-green-100',
    valueText: 'text-slate-900',
  },
  neutral: {
    iconWrap: 'bg-slate-100 text-slate-600 border-slate-200',
    valueText: 'text-slate-900',
  },
}

export default function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'primary',
  testId,
}) {
  const styles = TONE_STYLES[tone] || TONE_STYLES.primary

  return (
    <article
      data-testid={testId}
      className="bg-card rounded-xl border border-slate-200 p-5 flex flex-col justify-between"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {title}
          </h2>
          <p
            className={`mt-2 text-3xl font-bold tracking-tight ${styles.valueText}`}
          >
            {value}
          </p>
        </div>

        {Icon && (
          <div
            className={`h-10 w-10 rounded-lg border flex items-center justify-center shrink-0 ${styles.iconWrap}`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
      </div>

      {subtitle && (
        <p className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-500 leading-relaxed">
          {subtitle}
        </p>
      )}
    </article>
  )
}
