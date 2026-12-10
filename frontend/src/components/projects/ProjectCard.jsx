import { ArrowUpRight, CheckCircle2, User } from 'lucide-react'
import { Link } from 'react-router-dom'
import AvatarGroup from '../common/AvatarGroup.jsx'

export default function ProjectCard({ project, footerActions = null }) {
  const {
    _id,
    key,
    name,
    description,
    isArchived,
    ownerDetails,
    memberDetails = [],
    memberCount = 0,
    taskStats = {
      totalTasks: 0,
      completedTasks: 0,
      completionPercentage: 0,
    },
  } = project

  return (
    <article
      data-testid={`project-card-${key}`}
      className="bg-card rounded-xl border border-slate-200 p-5 flex flex-col justify-between transition-colors hover:border-slate-300"
    >
      <div>
        {/* Key & Status Row */}
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-md bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-semibold text-primary">
            {key}
          </span>

          {isArchived ? (
            <span className="inline-flex items-center rounded-md bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-medium text-amber-800">
              Archived
            </span>
          ) : (
            <span className="inline-flex items-center rounded-md bg-green-50 border border-green-200 px-2.5 py-0.5 text-xs font-medium text-success">
              Active
            </span>
          )}
        </div>

        {/* Title & Description */}
        <h2 className="mt-3 text-base font-semibold text-slate-900 leading-snug">
          <Link
            to={`/projects/${_id}`}
            className="hover:text-primary focus-visible:outline-2 focus-visible:outline-primary rounded"
          >
            {name}
          </Link>
        </h2>

        <p className="mt-1.5 text-sm text-slate-500 line-clamp-2 leading-relaxed">
          {description}
        </p>

        {/* Task Completion Progress */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
              <CheckCircle2
                className="h-3.5 w-3.5 text-success shrink-0"
                aria-hidden="true"
              />
              {taskStats.completedTasks} of {taskStats.totalTasks}{' '}
              {taskStats.totalTasks === 1 ? 'task' : 'tasks'} done
            </span>
            <span className="font-semibold text-slate-900">
              {taskStats.completionPercentage}%
            </span>
          </div>

          <div
            role="progressbar"
            aria-label={`${name} completion progress`}
            aria-valuenow={taskStats.completionPercentage}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 w-full rounded-full bg-slate-100 overflow-hidden"
          >
            <div
              style={{ width: `${taskStats.completionPercentage}%` }}
              className={`h-full rounded-full transition-all ${
                taskStats.completionPercentage === 100
                  ? 'bg-success'
                  : 'bg-primary'
              }`}
            />
          </div>
        </div>
      </div>

      {/* Owner, Members & Footer */}
      <div className="mt-5 pt-4 border-t border-slate-100 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Owner
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-slate-700 truncate">
              <User className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {ownerDetails?.name || 'Unassigned'}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <AvatarGroup users={memberDetails} max={4} size="sm" />
            <span className="text-xs text-slate-500">
              {memberCount} {memberCount === 1 ? 'member' : 'members'}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <Link
            to={`/projects/${_id}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary rounded"
          >
            <span>{isArchived ? 'View Read-Only Details' : 'Open Project'}</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>

          {footerActions}
        </div>
      </div>
    </article>
  )
}
