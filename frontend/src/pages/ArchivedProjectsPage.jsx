import { Archive } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import EmptyState from '../components/common/EmptyState.jsx'
import LoadingSpinner from '../components/common/LoadingSpinner.jsx'
import PageHeader from '../components/common/PageHeader.jsx'
import { useAuth } from '../context/useAuth.js'
import { projectService } from '../services/projectService.js'

export default function ArchivedProjectsPage() {
  const { user } = useAuth()
  const [archivedProjects, setArchivedProjects] = useState(null)

  useEffect(() => {
    let active = true
    projectService
      .getArchivedProjects(user)
      .then((data) => {
        if (active) setArchivedProjects(data)
      })
      .catch(() => {
        if (active) setArchivedProjects([])
      })
    return () => {
      active = false
    }
  }, [user])

  return (
    <div>
      <PageHeader
        title="Archived Projects"
        description="Archived projects are hidden from default views and remain read-only until restored by a manager (Phase 4)."
      />

      {!archivedProjects ? (
        <div className="py-12 flex justify-center">
          <LoadingSpinner label="Loading archived projects..." />
        </div>
      ) : archivedProjects.length === 0 ? (
        <EmptyState
          icon={Archive}
          title="No archived projects"
          description="Archived projects will appear here without losing their historical tasks."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {archivedProjects.map((project) => (
            <Link
              key={project._id}
              to={`/projects/${project._id}`}
              className="block bg-card rounded-xl border border-slate-200 p-5 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">
                  {project.key}
                </span>
                <span className="rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-xs font-medium text-amber-800">
                  Archived
                </span>
              </div>
              <h2 className="mt-3 text-base font-semibold text-slate-900">
                {project.name}
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                {project.description}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
