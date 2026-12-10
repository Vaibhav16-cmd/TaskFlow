import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'

function StatusTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null
  const item = payload[0]?.payload
  if (!item) return null

  return (
    <div className="rounded-lg border border-slate-200 bg-card px-3 py-2 shadow-sm text-xs">
      <div className="flex items-center gap-2 font-semibold text-slate-900">
        <span
          className="h-2.5 w-2.5 rounded-full shrink-0"
          style={{ backgroundColor: item.color }}
        />
        <span>{item.status}</span>
      </div>
      <p className="mt-1 text-slate-600">
        {item.count} {item.count === 1 ? 'task' : 'tasks'} ({item.percentage}%)
      </p>
    </div>
  )
}

export default function StatusBreakdownChart({
  data = [],
  totalTasks = 0,
}) {
  const nonZeroSlices = data.filter((entry) => entry.count > 0)

  return (
    <section
      aria-labelledby="status-breakdown-heading"
      data-testid="status-breakdown-card"
      className="bg-card rounded-xl border border-slate-200 p-5 sm:p-6 flex flex-col min-w-0"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2
            id="status-breakdown-heading"
            className="text-base font-semibold text-slate-900"
          >
            Tasks by Status
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Distribution across all five lifecycle states in visible active
            projects
          </p>
        </div>
        <span className="rounded-md bg-slate-100 border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 shrink-0">
          {totalTasks} total
        </span>
      </div>

      {totalTasks === 0 ? (
        <div className="flex-1 min-h-60 flex items-center justify-center text-center p-6">
          <p className="text-sm text-slate-500">
            No tasks available across visible active projects.
          </p>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
          <div
            className="sm:col-span-6 h-56 w-full min-w-0 relative"
            role="img"
            aria-label={`Donut chart of ${totalTasks} total tasks broken down by status`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={nonZeroSlices}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={82}
                  paddingAngle={nonZeroSlices.length > 1 ? 2 : 0}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                  isAnimationActive={false}
                >
                  {nonZeroSlices.map((entry) => (
                    <Cell key={entry.status} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip content={<StatusTooltip />} />
              </PieChart>
            </ResponsiveContainer>

            {/* Center total readout */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
            >
              <span className="text-2xl font-bold text-slate-900 leading-none">
                {totalTasks}
              </span>
              <span className="mt-1 text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Tasks
              </span>
            </div>
          </div>

          {/* Accessible status legend with exact counts & percentages */}
          <ul
            aria-label="Task status counts"
            className="sm:col-span-6 space-y-2.5"
          >
            {data.map((item) => (
              <li
                key={item.status}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
              >
                <span className="flex items-center gap-2 font-medium text-slate-700 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.status}</span>
                </span>
                <span className="font-semibold text-slate-900 shrink-0">
                  {item.count}{' '}
                  <span className="font-normal text-slate-500">
                    ({item.percentage}%)
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
