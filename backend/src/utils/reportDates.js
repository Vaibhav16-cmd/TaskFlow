const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
const WEEK_MS = 7 * DAY_MS
const month = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  timeZone: 'UTC',
})

function shortDate(date) {
  const day = String(date.getUTCDate()).padStart(2, '0')
  return day + ' ' + month.format(date)
}

export function trailingUtcWeeks(now) {
  const daysSinceMonday = (now.getUTCDay() + 6) % 7
  const monday = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() - daysSinceMonday,
  )

  return Array.from({ length: 8 }, (_, index) => {
    const start = new Date(monday - (7 - index) * WEEK_MS)
    const end = new Date(start.getTime() + WEEK_MS)
    const sunday = new Date(start.getTime() + 6 * DAY_MS)
    return {
      start,
      end,
      weekKey: start.toISOString().slice(0, 10),
      weekLabel: shortDate(start),
      weekRange: `${shortDate(start)} – ${shortDate(sunday)} UTC`,
      isCurrentWeek: index === 7,
    }
  })
}

export function formatOverdueDuration(overdueMs) {
  const days = Math.floor(overdueMs / DAY_MS)
  const hours = Math.floor((overdueMs % DAY_MS) / HOUR_MS)
  if (days > 0) {
    const label = `${days} ${days === 1 ? 'day' : 'days'}`
    return days >= 7 || hours === 0
      ? `${label} overdue`
      : `${label}, ${hours} ${hours === 1 ? 'hr' : 'hrs'} overdue`
  }
  if (hours > 0) return `${hours} ${hours === 1 ? 'hour' : 'hours'} overdue`
  const minutes = Math.max(1, Math.floor(overdueMs / (60 * 1000)))
  return `${minutes} ${minutes === 1 ? 'min' : 'mins'} overdue`
}
