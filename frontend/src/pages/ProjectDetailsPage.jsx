import { ArrowLeft, FolderKanban } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Button from '../components/common/Button.jsx'
import EmptyState from '../components/common/EmptyState.jsx'
import LoadingSpinner from '../components/common/LoadingSpinner.jsx'
import PageHeader from '../components/common/PageHeader.jsx'
import { useAuth } from '../context/useAuth.js'
import { projectService } from '../services/projectService.js'

export default function ProjectDetailsPage() {
  const { projectId } = useParams()
  const { user } = useAuth()
  const [project, setProject] = useState(undefined)

  useEffect(() => {
    let active = true
    projectService.getProjectById(projectId, user).then((data) => {
      if (active) setProject(data)
    })
    return () => {
      active = false
    }
  }, [projectId, user])

  if (project === undefined) {
    return (
      <div className="py-12 flex justify-center">
        <LoadingSpinner label="Loading project details..." />
      </div>
    )
  }

  if (!project) {
    return (
      <EmptyState
        icon={FolderKanban}
        title="Project not found or unavailable"
        description="This project does not exist or you are not a member of it."
        action={
          <Link to="/projects">
            <Button variant="secondary">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Projects
            </Button>
          </Link>
        }
      />
    )
  }

  return (
    <div>
      <PageHeader
        title={`${project.key} — ${project.name}`}
        description={project.description}
        badge={
          project.isArchived ? (
            <span className="rounded-md bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-medium text-amber-800">
              Archived (Read-Only)
            </span>
          ) : null
        }
      />

      <EmptyState
        icon={FolderKanban}
        title="Phase 4 — Project Workspace Placeholder"
        description="Project task table, member roster management, edit controls, and archive/restore actions will be implemented in Phase 4."
      />
    </div>
  )
}
