import { getUserInitials } from '../../utils/userUtils.js'

export default function AvatarGroup({ users = [], max = 4, size = 'sm' }) {
  const sizeClass =
    size === 'md' ? 'h-8 w-8 text-xs' : 'h-7 w-7 text-[11px]'

  const visibleUsers = users.slice(0, max)
  const remainingCount = Math.max(0, users.length - max)

  if (users.length === 0) {
    return <span className="text-xs text-slate-400">Unassigned</span>
  }

  return (
    <div className="flex items-center -space-x-1.5">
      {visibleUsers.map((member) => (
        <span
          key={member._id}
          title={`${member.name} (${member.role})`}
          style={{ backgroundColor: member.avatarColor || '#4F46E5' }}
          className={`${sizeClass} inline-flex items-center justify-center rounded-full ring-2 ring-white font-semibold text-white shrink-0`}
        >
          {getUserInitials(member.name)}
        </span>
      ))}
      {remainingCount > 0 && (
        <span
          title={`${remainingCount} more`}
          className={`${sizeClass} inline-flex items-center justify-center rounded-full ring-2 ring-white bg-slate-200 font-semibold text-slate-700 shrink-0`}
        >
          +{remainingCount}
        </span>
      )}
    </div>
  )
}
