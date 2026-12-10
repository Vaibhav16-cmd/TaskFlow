import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

function WeeklyCompletionTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null
  const item = payload[0]?.payload
  if (!item) return null

  return (
    <div className="rounded-lg border border-slate-200 bg-card px-3 py-2 shadow-sm text-xs">
      <div className="flex items-center gap-1.5 font-semibold text-slate-900">
        <span>{item.weekRange}</span>
        {item.isCurrentWeek && (
          <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
            Current
          </span>
        )}
      </div>
      <p className="mt-1 text-slate-700">
        <strong>{item.completions}</strong> completion{' '}
        {item.completions === 1 ? 'event' : 'events'}
      </p>
    </div>
  )
}

export default function WeeklyCompletionsChart({
  data = [],
  totalCompletions = 0,
  weekConvention = 'Monday 00:00:00.000Z – Sunday 23:59:59.999Z',
}) {
  return (
    <section
      aria-labelledby="weekly-completions-heading"
      data-testid="weekly-completions-card"
      className="bg-card rounded-xl border border-slate-200 p-5 sm:p-6 min-w-0"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h2
            id="weekly-completions-heading"
            className="text-base font-semibold text-slate-900"
          >
            Completions Over Last 8 Weeks
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Counts immutable task completion events across Monday-to-Sunday UTC
            calendar weeks (including zero-completion weeks and prior
            completions of reopened tasks)
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="rounded-md bg-green-50 border border-green-200 px-2.5 py-1 text-xs font-semibold text-success">
            {totalCompletions} in 8 weeks
          </span>
        </div>
      </div>

      <div
        className="mt-6 h-64 w-full min-w-0"
        role="img"
        aria-label={`Bar chart showing ${totalCompletions} task completion events across the last 8 calendar weeks`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke="#E2E8F0"
            />
            <XAxis
              dataKey="weekLabel"
              tick={{ fill: '#475569', fontSize: 12 }}
              axisLine={{ stroke: '#CBD5E1' }}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fill: '#64748B', fontSize: 12 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: '#F1F5F9' }}
              content={<WeeklyCompletionTooltip />}
            />
            <Bar
              dataKey="completions"
              radius={[6, 6, 0, 0]}
              maxBarSize={42}
              isAnimationActive={false}
            >
              {data.map((entry) => (
                <Cell
                  key={entry.weekKey}
                  fill={entry.isCurrentWeek ? '#16A34A' : '#4F46E5'}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-xs bg-primary"
              aria-hidden="true"
            />
            Prior weeks (Mon–Sun UTC)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-xs bg-success"
              aria-hidden="true"
            />
            Current calendar week
          </span>
        </div>
        <span>Week boundary: {weekConvention}</span>
      </div>
    </section>
  )
}
