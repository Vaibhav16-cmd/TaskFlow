import { Router } from 'express'
import {
  addProjectMemberHandler,
  archiveProjectHandler,
  createProjectHandler,
  getProjectByIdHandler,
  getProjectsHandler,
  removeProjectMemberHandler,
  restoreProjectHandler,
  updateProjectHandler,
} from '../controllers/projectController.js'
import {
  createProjectTaskHandler,
  getProjectTasksHandler,
} from '../controllers/taskController.js'
import { requireAuth, requireManager } from '../middleware/authMiddleware.js'
import { validateObjectIdParams } from '../middleware/validateRequest.js'
import { asyncHandler } from '../utils/asyncHandler.js'

const router = Router()

router.use(requireAuth)

router.get('/', asyncHandler(getProjectsHandler))
router.post('/', requireManager, asyncHandler(createProjectHandler))

router.get(
  '/:projectId',
  validateObjectIdParams('projectId'),
  asyncHandler(getProjectByIdHandler),
)

router.patch(
  '/:projectId',
  requireManager,
  validateObjectIdParams('projectId'),
  asyncHandler(updateProjectHandler),
)

router.post(
  '/:projectId/members',
  requireManager,
  validateObjectIdParams('projectId'),
  asyncHandler(addProjectMemberHandler),
)

router.delete(
  '/:projectId/members/:userId',
  requireManager,
  validateObjectIdParams('projectId', 'userId'),
  asyncHandler(removeProjectMemberHandler),
)

router.patch(
  '/:projectId/archive',
  requireManager,
  validateObjectIdParams('projectId'),
  asyncHandler(archiveProjectHandler),
)

router.patch(
  '/:projectId/restore',
  requireManager,
  validateObjectIdParams('projectId'),
  asyncHandler(restoreProjectHandler),
)

router.get(
  '/:projectId/tasks',
  validateObjectIdParams('projectId'),
  asyncHandler(getProjectTasksHandler),
)

router.post(
  '/:projectId/tasks',
  validateObjectIdParams('projectId'),
  asyncHandler(createProjectTaskHandler),
)

export default router
