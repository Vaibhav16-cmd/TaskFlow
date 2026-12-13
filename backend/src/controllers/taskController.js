import {
  addTaskComment,
  addTaskDependency,
  assignUsersToTask,
  bulkUpdateTasks,
  createTask,
  deleteTask,
  exportTasksCsv,
  getTaskDetails,
  getTaskTimeline,
  listMyActiveTasks,
  listProjectTasks,
  queryTasks,
  removeTaskDependency,
  transitionTaskStatus,
  unassignUserFromTask,
  updateTask,
} from '../services/taskService.js'

export async function queryTasksHandler(req, res) {
  const { tasks, pagination } = await queryTasks(req.query, req.user)
  res.status(200).json({
    success: true,
    tasks,
    pagination,
  })
}

export async function exportTasksCsvHandler(req, res) {
  const { csvContent, filename, exportedCount } = await exportTasksCsv(
    req.query,
    req.user,
  )
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Exported-Count', String(exportedCount))
  res.status(200).send(csvContent)
}

export async function bulkUpdateTasksHandler(req, res) {
  const { summary, results } = await bulkUpdateTasks(req.body, req.user)
  res.status(200).json({
    success: true,
    summary,
    results,
  })
}

export async function getProjectTasksHandler(req, res) {
  const tasks = await listProjectTasks(req.params.projectId, req.user)
  res.status(200).json({
    success: true,
    tasks,
  })
}

export async function createProjectTaskHandler(req, res) {
  const task = await createTask(req.params.projectId, req.body, req.user)
  res.status(201).json({
    success: true,
    task,
  })
}

export async function getMyTasksHandler(req, res) {
  const tasks = await listMyActiveTasks(req.user, req.query)
  res.status(200).json({
    success: true,
    tasks,
  })
}

export async function getTaskByIdHandler(req, res) {
  const task = await getTaskDetails(req.params.taskId, req.user)
  res.status(200).json({
    success: true,
    task,
  })
}

export async function updateTaskHandler(req, res) {
  const task = await updateTask(req.params.taskId, req.body, req.user)
  res.status(200).json({
    success: true,
    task,
  })
}

export async function deleteTaskHandler(req, res) {
  const task = await deleteTask(req.params.taskId, req.user)
  res.status(200).json({
    success: true,
    task,
  })
}

export async function transitionTaskStatusHandler(req, res) {
  const task = await transitionTaskStatus(
    req.params.taskId,
    req.body,
    req.user,
  )
  res.status(200).json({
    success: true,
    task,
  })
}

export async function assignUsersHandler(req, res) {
  const task = await assignUsersToTask(req.params.taskId, req.body, req.user)
  res.status(200).json({
    success: true,
    task,
  })
}

export async function unassignUserHandler(req, res) {
  const task = await unassignUserFromTask(
    req.params.taskId,
    req.params.userId,
    req.user,
  )
  res.status(200).json({
    success: true,
    task,
  })
}

export async function addTaskDependencyHandler(req, res) {
  const task = await addTaskDependency(req.params.taskId, req.body, req.user)
  res.status(200).json({
    success: true,
    task,
  })
}

export async function removeTaskDependencyHandler(req, res) {
  const task = await removeTaskDependency(
    req.params.taskId,
    req.params.blockerId,
    req.user,
  )
  res.status(200).json({
    success: true,
    task,
  })
}

export async function getTaskTimelineHandler(req, res) {
  const events = await getTaskTimeline(req.params.taskId, req.user)
  res.status(200).json({
    success: true,
    events,
  })
}

export async function addTaskCommentHandler(req, res) {
  const { event, task } = await addTaskComment(
    req.params.taskId,
    req.body,
    req.user,
  )
  res.status(201).json({
    success: true,
    event,
    task,
  })
}
