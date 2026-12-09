import { FolderKanban } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import EmptyState from '../components/common/EmptyState.jsx'
import LoadingSpinner from '../components/common/LoadingSpinner.jsx'
import PageHeader from '../components/common/PageHeader.jsx'
import { useAuth } from '../context/useAuth.js'
import { projectService } from '../services/projectService.js'

export default function ProjectsPage() {
  const { user, isManager } = useAuth()
  const [projects, setProjects] = useState(null)

  useEffect(() => {
    let active = true
    projectService.getActiveProjects(user).then((data) => {
      if (active) setProjects(data)
    })
    return () => {
      active = false
    }
  }, [user])

  return (
    <div>
      <PageHeader
        title="Projects"
        description={
          isManager
            ? 'All active client projects across the portfolio. Create, edit, archive, and roster management arrive in Phase 4.'
            : 'Active projects you belong to. Projects outside your membership are excluded.'
        }
      />

      {!projects ? (
        <div className="py-12 flex justify-center">
          <LoadingSpinner label="Loading projects..." />
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No active projects"
          description="You do not belong to any active projects yet."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((project) => (
            <Link
              key={project._id}
              to={`/projects/${project._id}`}
              className="block bg-card rounded-xl border border-slate-200 p-5 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-md bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-xs font-semibold text-primary">
                  {project.key}
                </span>
                <span className="text-xs text-slate-500">
                  {project.members.length} members
                </span>
              </div>
              <h2 className="mt-3 text-base font-semibold text-slate-900">
                {project.name}
              </h2>
              <p className="mt-1.5 text-sm text-slate-500 line-clamp-2">
                {project.description}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
