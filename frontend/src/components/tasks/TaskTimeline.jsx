import {
  AlertCircle,
  GitCommitHorizontal,
  Link2,
  Lock,
  MessageSquare,
  PlusCircle,
  Send,
  Trash2,
  UserMinus,
  UserPlus,
} from 'lucide-react'
import { useState } from 'react'
import {
  formatTaskEventDescription,
  formatUtcTimestamp,
} from '../../utils/taskEventFormatter.js'
import { getUserInitials } from '../../utils/userUtils.js'
import Button from '../common/Button.jsx'
import LoadingSpinner from '../common/LoadingSpinner.jsx'

function getEventIconConfig(eventType) {
  switch (eventType) {
    case 'task_created':
      return {
        icon: PlusCircle,
        bg: 'bg-indigo-50 text-primary border-indigo-200',
      }
    case 'comment':
      return {
        icon: MessageSquare,
        bg: 'bg-blue-50 text-blue-700 border-blue-200',
      }
    case 'assigned':
      return {
        icon: UserPlus,
        bg: 'bg-green-50 text-success border-green-200',
      }
    case 'unassigned':
      return {
        icon: UserMinus,
        bg: 'bg-amber-50 text-amber-700 border-amber-200',
      }
    case 'dependency_added':
    case 'dependency_removed':
      return {
        icon: Link2,
        bg: 'bg-slate-100 text-slate-700 border-slate-200',
      }
    case 'task_deleted':
      return {
        icon: Trash2,
        bg: 'bg-red-50 text-danger border-red-200',
      }
    default:
      return {
        icon: GitCommitHorizontal,
        bg: 'bg-slate-100 text-slate-600 border-slate-200',
      }
  }
}

export default function TaskTimeline({
  events = [],
  isReadOnly = false,
  readOnlyReason = 'Comments are disabled while this task is read-only.',
  onAddComment,
}) {
  const [commentText, setCommentText] = useState('')
  const [commentError, setCommentError] = useState('')
  const [isPosting, setIsPosting] = useState(false)

  const handleSubmitComment = async (event) => {
    event.preventDefault()
    setCommentError('')

    const trimmed = commentText.trim()
    if (!trimmed) {
      setCommentError('Comment cannot be empty.')
      return
    }

    setIsPosting(true)
    try {
      await onAddComment(trimmed)
      setCommentText('')
    } catch (error) {
      setCommentError(
        error?.response?.data?.message ||
          error?.message ||
          'Unable to add comment.',
      )
    } finally {
      setIsPosting(false)
    }
  }

  return (
    <section
      aria-labelledby="task-timeline-heading"
      className="bg-card rounded-xl border border-slate-200 p-5 sm:p-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-200">
        <div>
          <h2
            id="task-timeline-heading"
            className="text-base font-semibold text-slate-900"
          >
            Activity &amp; Comments ({events.length})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Immutable audit history of all field changes, assignments,
            dependencies, and comments
          </p>
        </div>

        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 self-start sm:self-auto">
          <Lock className="h-3 w-3" aria-hidden="true" />
          Append-only history
        </span>
      </div>

      {/* Chronological Event Stream */}
      {events.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">
          No activity recorded for this task yet.
        </p>
      ) : (
        <ol className="mt-5 space-y-4" aria-label="Task activity timeline">
          {events.map((evt) => {
            const isComment = evt.eventType === 'comment'
            const { icon: EventIcon, bg } = getEventIconConfig(evt.eventType)
            const actorName = evt.actorDetails?.name || 'Unknown user'

            return (
              <li
                key={evt._id}
                data-testid={`timeline-event-${evt.eventType}`}
                className="flex items-start gap-3"
              >
                {isComment ? (
                  <span
                    style={{
                      backgroundColor:
                        evt.actorDetails?.avatarColor || '#4F46E5',
                    }}
                    className="h-8 w-8 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0 mt-0.5"
                    aria-hidden="true"
                  >
                    {getUserInitials(actorName)}
                  </span>
                ) : (
                  <span
                    className={`h-8 w-8 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${bg}`}
                    aria-hidden="true"
                  >
                    <EventIcon className="h-4 w-4" />
                  </span>
                )}

                <div className="min-w-0 flex-1">
                  {isComment ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">
                          {actorName}
                        </span>
                        <time
                          dateTime={evt.createdAt}
                          className="text-[11px] text-slate-500"
                        >
                          {formatUtcTimestamp(evt.createdAt)}
                        </time>
                      </div>
                      <p className="mt-1.5 text-sm text-slate-700 whitespace-pre-wrap break-words leading-relaxed">
                        {evt.commentBody}
                      </p>
                    </div>
                  ) : (
                    <div className="py-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-sm text-slate-700">
                          {formatTaskEventDescription(evt)}
                        </p>
                        <time
                          dateTime={evt.createdAt}
                          className="text-[11px] text-slate-400 shrink-0"
                        >
                          {formatUtcTimestamp(evt.createdAt)}
                        </time>
                      </div>

                      {evt.eventType === 'field_changed' &&
                        evt.field === 'description' && (
                          <div className="mt-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 space-y-1">
                            <p className="line-through text-slate-400 break-words">
                              {evt.oldValue || '(empty description)'}
                            </p>
                            <p className="text-slate-700 break-words">
                              {evt.newValue || '(empty description)'}
                            </p>
                          </div>
                        )}
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}

      {/* Add Comment Form (Append-Only) */}
      <div className="mt-6 pt-5 border-t border-slate-200">
        {isReadOnly ? (
          <p className="text-xs text-slate-500 italic">{readOnlyReason}</p>
        ) : (
          <form onSubmit={handleSubmitComment} noValidate className="space-y-3">
            <label
              htmlFor="task-comment-input"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Add Comment
            </label>

            {commentError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-danger"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{commentError}</span>
              </div>
            )}

            <textarea
              id="task-comment-input"
              rows={3}
              placeholder="Write an update or note... (Comments are permanent once posted)"
              value={commentText}
              onChange={(e) => {
                setCommentText(e.target.value)
                if (commentError) setCommentError('')
              }}
              disabled={isPosting}
              className="block w-full rounded-lg border border-slate-300 bg-card px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />

            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-400">
                Timeline entries and comments cannot be edited or deleted.
              </span>
              <Button type="submit" variant="primary" disabled={isPosting}>
                {isPosting ? (
                  <>
                    <LoadingSpinner size="sm" label="" />
                    <span>Posting...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Post Comment</span>
                  </>
                )}
              </Button>
            </div>
          </form>
        )}
      </div>
    </section>
  )
}
