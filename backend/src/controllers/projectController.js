import {
  addProjectMember,
  archiveProject,
  createProject,
  getProjectDetails,
  listProjects,
  removeProjectMember,
  restoreProject,
  updateProject,
} from '../services/projectService.js'

export async function getProjectsHandler(req, res) {
  const projects = await listProjects(req.user, req.query)
  res.status(200).json({
    success: true,
    projects,
  })
}

export async function getProjectByIdHandler(req, res) {
  const project = await getProjectDetails(req.params.projectId, req.user)
  res.status(200).json({
    success: true,
    project,
  })
}

export async function createProjectHandler(req, res) {
  const project = await createProject(req.body, req.user)
  res.status(201).json({
    success: true,
    project,
  })
}

export async function updateProjectHandler(req, res) {
  const project = await updateProject(req.params.projectId, req.body, req.user)
  res.status(200).json({
    success: true,
    project,
  })
}

export async function addProjectMemberHandler(req, res) {
  const project = await addProjectMember(
    req.params.projectId,
    req.body,
    req.user,
  )
  res.status(200).json({
    success: true,
    project,
  })
}

export async function removeProjectMemberHandler(req, res) {
  const result = await removeProjectMember(
    req.params.projectId,
    req.params.userId,
    req.user,
  )
  res.status(200).json({
    success: true,
    ...result,
  })
}

export async function archiveProjectHandler(req, res) {
  const project = await archiveProject(req.params.projectId, req.user)
  res.status(200).json({
    success: true,
    project,
  })
}

export async function restoreProjectHandler(req, res) {
  const project = await restoreProject(req.params.projectId, req.user)
  res.status(200).json({
    success: true,
    project,
  })
}
