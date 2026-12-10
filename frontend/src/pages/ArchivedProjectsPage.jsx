import { AlertCircle, Archive, RotateCcw, Search, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import Button from '../components/common/Button.jsx'
import EmptyState from '../components/common/EmptyState.jsx'
import LoadingSpinner from '../components/common/LoadingSpinner.jsx'
import PageHeader from '../components/common/PageHeader.jsx'
import ProjectCard from '../components/projects/ProjectCard.jsx'
import { useAuth } from '../context/useAuth.js'
import { useToast } from '../context/useToast.js'
import { projectService } from '../services/projectService.js'

export default function ArchivedProjectsPage() {
  const { user } = useAuth()
  const toast = useToast()
  const outletContext = useOutletContext() || {}
  const refreshAlertCount = outletContext.refreshAlertCount

  const [archivedProjects, setArchivedProjects] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [restoringId, setRestoringId] = useState('')

  const loadArchivedProjects = useCallback(async () => {
    if (!user) return
    setIsLoading(true)
    setErrorMessage('')
    try {
      const data = await projectService.getArchivedProjects(user)
      setArchivedProjects(data)
    } catch (error) {
      setErrorMessage(
        error?.response?.data?.message ||
          error?.message ||
          'Unable to load archived projects.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (!user) return undefined
    let isMounted = true

    projectService
      .getArchivedProjects(user)
      .then((data) => {
        if (isMounted) {
          setArchivedProjects(data)
          setErrorMessage('')
          setIsLoading(false)
        }
      })
      .catch((error) => {
        if (isMounted) {
          setErrorMessage(
            error?.response?.data?.message ||
              error?.message ||
              'Unable to load archived projects.',
          )
          setIsLoading(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [user])

  const filteredProjects = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    if (!query) return archivedProjects
    return archivedProjects.filter(
      (project) =>
        project.name.toLowerCase().includes(query) ||
        project.key.toLowerCase().includes(query),
    )
  }, [archivedProjects, searchQuery])

  const handleRestore = async (project) => {
    setRestoringId(project._id)
    try {
      const restored = await projectService.restoreProject(project._id, user)
      setArchivedProjects((prev) =>
        prev.filter((item) => item._id !== project._id),
      )
      if (typeof refreshAlertCount === 'function') {
        await refreshAlertCount()
      }
      toast.success(
        `Restored ${restored.key}`,
        `${restored.name} is active again and visible in Projects and Dashboard.`,
      )
    } catch (error) {
      toast.error(
        'Could not restore project',
        error?.response?.data?.message || error?.message,
      )
    } finally {
      setRestoringId('')
    }
  }

  return (
    <div className="min-w-0">
      <PageHeader
        title="Archived Projects"
        description="Archived projects remain accessible in read-only mode with all tasks, memberships, and history preserved until restored."
        badge={
          !isLoading && !errorMessage ? (
            <span className="inline-flex items-center rounded-md bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              {archivedProjects.length} archived
            </span>
          ) : null
        }
      />

      {isLoading ? (
        <div className="bg-card rounded-xl border border-slate-200 py-20 flex justify-center">
          <LoadingSpinner label="Loading archived projects..." />
        </div>
      ) : errorMessage ? (
        <div
          role="alert"
          className="bg-card rounded-xl border border-red-200 p-6 sm:p-8 text-center max-w-xl mx-auto"
        >
          <div className="mx-auto mb-3 h-11 w-11 rounded-lg bg-red-50 text-danger flex items-center justify-center">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            Could not load archived projects
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">{errorMessage}</p>
          <div className="mt-5 flex justify-center">
            <Button variant="primary" onClick={loadArchivedProjects}>
              Try Again
            </Button>
          </div>
        </div>
      ) : archivedProjects.length === 0 ? (
        <EmptyState
          icon={Archive}
          title="No archived projects"
          description="All portfolio projects are currently active. When a manager archives a project, it moves here without losing any historical tasks."
          action={
            <Link to="/projects">
              <Button variant="secondary">View Active Projects</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          <div className="relative w-full sm:max-w-sm">
            <Search
              className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search archived projects by name or key"
              placeholder="Search archived projects..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="block w-full rounded-lg border border-slate-300 bg-card pl-10 pr-9 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {filteredProjects.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No matching archived projects"
              description={`No archived project matched "${searchQuery.trim()}".`}
              action={
                <Button variant="secondary" onClick={() => setSearchQuery('')}>
                  Clear Search
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredProjects.map((project) => {
                const isRestoring = restoringId === project._id
                return (
                  <ProjectCard
                    key={project._id}
                    project={project}
                    footerActions={
                      <button
                        type="button"
                        disabled={Boolean(restoringId)}
                        onClick={() => handleRestore(project)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-white hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isRestoring ? 'Restoring...' : 'Restore'}</span>
                      </button>
                    }
                  />
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
