import { AlertCircle, FolderKanban, Plus, Search, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Button from '../components/common/Button.jsx'
import EmptyState from '../components/common/EmptyState.jsx'
import LoadingSpinner from '../components/common/LoadingSpinner.jsx'
import PageHeader from '../components/common/PageHeader.jsx'
import ProjectCard from '../components/projects/ProjectCard.jsx'
import ProjectFormModal from '../components/projects/ProjectFormModal.jsx'
import { useAuth } from '../context/useAuth.js'
import { useToast } from '../context/useToast.js'
import { projectService } from '../services/projectService.js'

export default function ProjectsPage() {
  const { user, isManager } = useAuth()
  const toast = useToast()

  const [projects, setProjects] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)

  const loadProjects = useCallback(async () => {
    if (!user) return
    setIsLoading(true)
    setErrorMessage('')
    try {
      const data = await projectService.getActiveProjects(user)
      setProjects(data)
    } catch (error) {
      setErrorMessage(
        error?.response?.data?.message ||
          error?.message ||
          'Unable to load active projects.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (!user) return undefined
    let isMounted = true

    projectService
      .getActiveProjects(user)
      .then((data) => {
        if (isMounted) {
          setProjects(data)
          setErrorMessage('')
          setIsLoading(false)
        }
      })
      .catch((error) => {
        if (isMounted) {
          setErrorMessage(
            error?.response?.data?.message ||
              error?.message ||
              'Unable to load active projects.',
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
    if (!query) return projects
    return projects.filter(
      (project) =>
        project.name.toLowerCase().includes(query) ||
        project.key.toLowerCase().includes(query),
    )
  }, [projects, searchQuery])

  const handleProjectCreated = (createdProject) => {
    setProjects((prev) => [createdProject, ...prev])
    setIsCreateModalOpen(false)
    toast.success(
      'Project created',
      `${createdProject.key} — ${createdProject.name} is now active.`,
    )
  }

  return (
    <div className="min-w-0">
      <PageHeader
        title="Projects"
        description={
          isManager
            ? 'All active client projects across the portfolio. Archived projects are hidden from default views.'
            : 'Active projects you belong to. Projects outside your membership are excluded.'
        }
        badge={
          !isLoading && !errorMessage ? (
            <span className="inline-flex items-center rounded-md bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-semibold text-primary">
              {projects.length} active{' '}
              {projects.length === 1 ? 'project' : 'projects'}
            </span>
          ) : null
        }
        actions={
          isManager ? (
            <Button
              variant="primary"
              onClick={() => setIsCreateModalOpen(true)}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create Project</span>
            </Button>
          ) : null
        }
      />

      {isLoading ? (
        <div className="bg-card rounded-xl border border-slate-200 py-20 flex justify-center">
          <LoadingSpinner label="Loading active projects..." />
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
            Could not load projects
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">{errorMessage}</p>
          <div className="mt-5 flex justify-center">
            <Button variant="primary" onClick={loadProjects}>
              Try Again
            </Button>
          </div>
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No active projects"
          description={
            isManager
              ? 'Create your first project or restore an archived project to begin organizing work.'
              : 'You do not belong to any active projects yet. Ask a manager to add you to a project team.'
          }
          action={
            isManager ? (
              <Button
                variant="primary"
                onClick={() => setIsCreateModalOpen(true)}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create Project</span>
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="space-y-5">
          {/* Search Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative w-full sm:max-w-sm">
              <Search
                className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search projects by name or key"
                placeholder="Search by project name or key..."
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

            {searchQuery.trim() && (
              <p className="text-xs text-slate-500">
                Showing <strong>{filteredProjects.length}</strong> of{' '}
                {projects.length} active projects
              </p>
            )}
          </div>

          {filteredProjects.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No matching projects"
              description={`No active project matched "${searchQuery.trim()}". Try searching by another project name or short key.`}
              action={
                <Button variant="secondary" onClick={() => setSearchQuery('')}>
                  Clear Search
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredProjects.map((project) => (
                <ProjectCard key={project._id} project={project} />
              ))}
            </div>
          )}
        </div>
      )}

      {isManager && isCreateModalOpen && (
        <ProjectFormModal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          mode="create"
          currentUser={user}
          onSaved={handleProjectCreated}
        />
      )}
    </div>
  )
}
