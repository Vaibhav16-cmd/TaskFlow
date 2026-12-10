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

function WorkloadTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null
  const item = payload[0]?.payload
  if (!item) return null

  return (
    <div className="rounded-lg border border-slate-200 bg-card px-3 py-2 shadow-sm text-xs">
      <p className="font-semibold text-slate-900">{item.name}</p>
      {item.role && (
        <p className="text-[11px] uppercase tracking-wide text-slate-500 mt-0.5">
          {item.role}
        </p>
      )}
      <p className="mt-1 text-slate-700">
        <strong>{item.openTasks}</strong> open{' '}
        {item.openTasks === 1 ? 'task' : 'tasks'}
      </p>
    </div>
  )
}

export default function AssigneeWorkloadChart({ data = [] }) {
  const chartHeight = Math.max(230, data.length * 44)

  return (
    <section
      aria-labelledby="assignee-workload-heading"
      data-testid="assignee-workload-card"
      className="bg-card rounded-xl border border-slate-200 p-5 sm:p-6 flex flex-col min-w-0"
    >
      <div>
        <h2
          id="assignee-workload-heading"
          className="text-base font-semibold text-slate-900"
        >
          Open Workload by Assignee
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Open tasks per team member across visible active projects
          (multi-assignee tasks count once per assigned person)
        </p>
      </div>

      {data.length === 0 ? (
        <div className="flex-1 min-h-60 flex items-center justify-center text-center p-6">
          <p className="text-sm text-slate-500">
            No project members or open assignments available.
          </p>
        </div>
      ) : (
        <>
          <div
            style={{ height: `${chartHeight}px` }}
            className="mt-5 w-full min-w-0"
            role="img"
            aria-label="Horizontal bar chart showing open tasks assigned to each team member"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data}
                layout="vertical"
                margin={{ top: 4, right: 18, left: 4, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  horizontal={false}
                  stroke="#E2E8F0"
                />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={112}
                  tick={{ fill: '#334155', fontSize: 12, fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  content={<WorkloadTooltip />}
                />
                <Bar
                  dataKey="openTasks"
                  radius={[0, 6, 6, 0]}
                  barSize={20}
                  isAnimationActive={false}
                >
                  {data.map((entry) => (
                    <Cell
                      key={entry.assigneeId}
                      fill={entry.isUnassigned ? '#94A3B8' : '#4F46E5'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Compact accessible readout list */}
          <ul
            aria-label="Assignee open task summary"
            className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap gap-2 text-xs"
          >
            {data.map((entry) => (
              <li
                key={entry.assigneeId}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700"
              >
                <span className="font-medium">{entry.name}:</span>
                <span className="font-semibold text-slate-900">
                  {entry.openTasks}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
