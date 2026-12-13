import { Router } from 'express'
import {
  addTaskCommentHandler,
  addTaskDependencyHandler,
  assignUsersHandler,
  bulkUpdateTasksHandler,
  deleteTaskHandler,
  exportTasksCsvHandler,
  getMyTasksHandler,
  getTaskByIdHandler,
  getTaskTimelineHandler,
  queryTasksHandler,
  removeTaskDependencyHandler,
  transitionTaskStatusHandler,
  unassignUserHandler,
  updateTaskHandler,
} from '../controllers/taskController.js'
import { requireAuth, requireManager } from '../middleware/authMiddleware.js'
import { validateObjectIdParams } from '../middleware/validateRequest.js'
import { asyncHandler } from '../utils/asyncHandler.js'

const router = Router()

router.use(requireAuth)

// Static task collection routes MUST be registered before dynamic `/:taskId` routes
router.get('/', asyncHandler(queryTasksHandler))
router.get('/export/csv', asyncHandler(exportTasksCsvHandler))
router.get('/export', asyncHandler(exportTasksCsvHandler))
router.post('/bulk', asyncHandler(bulkUpdateTasksHandler))
router.get('/my', asyncHandler(getMyTasksHandler))

router.get(
  '/:taskId',
  validateObjectIdParams('taskId'),
  asyncHandler(getTaskByIdHandler),
)

router.patch(
  '/:taskId',
  validateObjectIdParams('taskId'),
  asyncHandler(updateTaskHandler),
)

router.delete(
  '/:taskId',
  requireManager,
  validateObjectIdParams('taskId'),
  asyncHandler(deleteTaskHandler),
)

router.patch(
  '/:taskId/status',
  validateObjectIdParams('taskId'),
  asyncHandler(transitionTaskStatusHandler),
)

router.post(
  '/:taskId/assignees',
  validateObjectIdParams('taskId'),
  asyncHandler(assignUsersHandler),
)

router.delete(
  '/:taskId/assignees/:userId',
  validateObjectIdParams('taskId', 'userId'),
  asyncHandler(unassignUserHandler),
)

router.post(
  '/:taskId/dependencies',
  validateObjectIdParams('taskId'),
  asyncHandler(addTaskDependencyHandler),
)

router.delete(
  '/:taskId/dependencies/:blockerId',
  validateObjectIdParams('taskId', 'blockerId'),
  asyncHandler(removeTaskDependencyHandler),
)

// Both `/activity` (existing frontend service contract) and `/timeline` (Phase 10 alias) are supported;
// no update or delete endpoints exist on timeline/comments for any role.
router.get(
  '/:taskId/activity',
  validateObjectIdParams('taskId'),
  asyncHandler(getTaskTimelineHandler),
)

router.get(
  '/:taskId/timeline',
  validateObjectIdParams('taskId'),
  asyncHandler(getTaskTimelineHandler),
)

router.post(
  '/:taskId/comments',
  validateObjectIdParams('taskId'),
  asyncHandler(addTaskCommentHandler),
)

export default router
