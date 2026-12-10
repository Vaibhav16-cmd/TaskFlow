/**
 * Date and calendar-week utilities for TaskFlow analytics.
 *
 * Convention:
 * - Timezone: UTC (matches ISO-8601 timestamps stored in MongoDB and future Express server aggregation).
 * - Calendar week: ISO Monday 00:00:00.000Z through Sunday 23:59:59.999Z.
 */

const DAY_MS = 24 * 60 * 60 * 1000
const WEEK_MS = 7 * DAY_MS

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

/**
 * Returns the UTC timestamp (ms) for Monday 00:00:00.000Z of the week containing `referenceDate`.
 */
export function getUtcWeekStartMs(referenceDate = new Date()) {
  const d =
    referenceDate instanceof Date ? referenceDate : new Date(referenceDate)
  const utcDay = d.getUTCDay() // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const daysSinceMonday = (utcDay + 6) % 7

  return Date.UTC(
    d.getUTCFullYear(),
    d.getUTCMonth(),
    d.getUTCDate() - daysSinceMonday,
    0,
    0,
    0,
    0,
  )
}

/**
 * Returns { weekStartMs, weekEndMs } for the Monday-to-Sunday UTC week containing `referenceDate`.
 * weekEndMs is Sunday 23:59:59.999Z (inclusive).
 */
export function getUtcWeekBounds(referenceDate = new Date()) {
  const weekStartMs = getUtcWeekStartMs(referenceDate)
  const weekEndMs = weekStartMs + WEEK_MS - 1
  return { weekStartMs, weekEndMs }
}

/**
 * Formats a UTC date timestamp as "DD Mon" (e.g. "07 Dec").
 */
export function formatShortUtcDate(ms) {
  const d = new Date(ms)
  const day = String(d.getUTCDate()).padStart(2, '0')
  const month = SHORT_MONTHS[d.getUTCMonth()]
  return `${day} ${month}`
}

/**
 * Generates an ordered array of the last `weekCount` Monday-to-Sunday UTC calendar weeks,
 * ending with the current calendar week.
 */
export function buildTrailingUtcWeeks(referenceDate = new Date(), weekCount = 8) {
  const currentWeekStartMs = getUtcWeekStartMs(referenceDate)
  const weeks = []

  for (let offset = weekCount - 1; offset >= 0; offset -= 1) {
    const startMs = currentWeekStartMs - offset * WEEK_MS
    const endMs = startMs + WEEK_MS - 1
    const sundayStartMs = startMs + 6 * DAY_MS

    weeks.push({
      weekKey: new Date(startMs).toISOString().slice(0, 10),
      label: formatShortUtcDate(startMs),
      rangeLabel: `${formatShortUtcDate(startMs)} – ${formatShortUtcDate(sundayStartMs)} UTC`,
      startMs,
      endMs,
      isCurrentWeek: offset === 0,
    })
  }

  return weeks
}

/**
 * Checks whether an ISO timestamp string falls inclusively within [startMs, endMs].
 */
export function isIsoWithinBounds(isoString, startMs, endMs) {
  if (!isoString) return false
  const ts = new Date(isoString).getTime()
  if (Number.isNaN(ts)) return false
  return ts >= startMs && ts <= endMs
}

/**
 * Checks whether a dueDate ISO string has strictly passed relative to `nowMs`.
 * Tasks without a dueDate (null/empty) are never overdue.
 */
export function isPastDue(dueDateIso, nowMs = Date.now()) {
  if (!dueDateIso) return false
  const ts = new Date(dueDateIso).getTime()
  if (Number.isNaN(ts)) return false
  return ts < nowMs
}

/**
 * Formats how long a task has been overdue relative to `nowMs`
 * (e.g. "6 days, 4 hrs overdue", "1 day overdue", "5 hours overdue", "12 mins overdue").
 */
export function formatOverdueDuration(dueDateIso, nowMs = Date.now()) {
  if (!dueDateIso) return ''
  const dueMs = new Date(dueDateIso).getTime()
  if (Number.isNaN(dueMs) || dueMs >= nowMs) return ''

  const elapsedMs = nowMs - dueMs
  const HOUR_MS = 60 * 60 * 1000
  const MINUTE_MS = 60 * 1000

  if (elapsedMs >= DAY_MS) {
    const days = Math.floor(elapsedMs / DAY_MS)
    const remHours = Math.floor((elapsedMs % DAY_MS) / HOUR_MS)
    if (days >= 7 || remHours === 0) {
      return `${days} ${days === 1 ? 'day' : 'days'} overdue`
    }
    return `${days} ${days === 1 ? 'day' : 'days'}, ${remHours} ${
      remHours === 1 ? 'hr' : 'hrs'
    } overdue`
  }

  if (elapsedMs >= HOUR_MS) {
    const hours = Math.floor(elapsedMs / HOUR_MS)
    return `${hours} ${hours === 1 ? 'hour' : 'hours'} overdue`
  }

  const mins = Math.max(1, Math.floor(elapsedMs / MINUTE_MS))
  return `${mins} ${mins === 1 ? 'min' : 'mins'} overdue`
}
