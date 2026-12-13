import { formatShortUtcDate } from './dateUtils.js'

const capitalize = (val) => {
  if (!val) return ''
  const s = String(val)
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function formatUtcDateWithYear(isoString) {
  if (!isoString) return 'None'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return 'Invalid date'
  return `${formatShortUtcDate(date.getTime())} ${date.getUTCFullYear()}`
}

export function formatUtcTimestamp(isoString) {
  if (!isoString) return ''
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''
  const hours = String(date.getUTCHours()).padStart(2, '0')
  const mins = String(date.getUTCMinutes()).padStart(2, '0')
  return `${formatUtcDateWithYear(isoString)}, ${hours}:${mins} UTC`
}

/**
 * Generates a human-readable audit sentence for a task timeline event.
 * Examples:
 * - "Aarav Mehta changed status from In Progress to In Review."
 * - "Priya Nair changed priority from Medium to High."
 * - "Marcus Vance was assigned by Aarav Mehta."
 */
export function formatTaskEventDescription(event) {
  const actorName = event?.actorDetails?.name || 'Unknown user'

  switch (event?.eventType) {
    case 'task_created':
      if (event.metadata?.source === 'demo_seed_fixture') {
        return `${actorName} is the recorded creator in the demo fixture.`
      }
      return `${actorName} created this task in Backlog.`

    case 'task_deleted':
      return `${actorName} deleted this task (previous status: ${event.oldValue || 'Unknown'}).`

    case 'assigned': {
      const targetName =
        event?.targetUserDetails?.name || event?.newValue || 'a team member'
      return `${targetName} was assigned by ${actorName}.`
    }

    case 'unassigned': {
      const targetName =
        event?.targetUserDetails?.name || event?.oldValue || 'a team member'
      if (event?.metadata?.reason === 'project_member_removed') {
        return `${targetName} was unassigned by ${actorName} (removed from project membership).`
      }
      return `${targetName} was unassigned by ${actorName}.`
    }

    case 'dependency_added': {
      const blockerLabel =
        event?.metadata?.blockerTaskKey ||
        event?.targetTaskDetails?.taskKey ||
        event?.newValue ||
        'blocking task'
      return `${actorName} added blocking dependency ${blockerLabel}.`
    }

    case 'dependency_removed': {
      const blockerLabel =
        event?.metadata?.blockerTaskKey ||
        event?.targetTaskDetails?.taskKey ||
        event?.oldValue ||
        'blocking task'
      return `${actorName} removed blocking dependency ${blockerLabel}.`
    }

    case 'field_changed': {
      if (event.field === 'status') {
        return `${actorName} changed status from ${event.oldValue} to ${event.newValue}.`
      }
      if (event.field === 'priority') {
        return `${actorName} changed priority from ${capitalize(event.oldValue)} to ${capitalize(event.newValue)}.`
      }
      if (event.field === 'dueDate') {
        if (!event.oldValue && event.newValue) {
          return `${actorName} set due date to ${formatUtcDateWithYear(event.newValue)}.`
        }
        if (event.oldValue && !event.newValue) {
          return `${actorName} cleared due date (was ${formatUtcDateWithYear(event.oldValue)}).`
        }
        return `${actorName} changed due date from ${formatUtcDateWithYear(event.oldValue)} to ${formatUtcDateWithYear(event.newValue)}.`
      }
      if (event.field === 'title') {
        return `${actorName} changed title from "${event.oldValue}" to "${event.newValue}".`
      }
      if (event.field === 'description') {
        return `${actorName} updated the task description.`
      }
      return `${actorName} updated ${event.field || 'task'}.`
    }

    case 'comment':
      return `${actorName} commented`

    default:
      return `${actorName} recorded an update.`
  }
}
