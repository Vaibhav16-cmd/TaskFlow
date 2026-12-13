import { Router } from 'express'
import { dismissAlertHandler, getOverdueAlertsHandler } from '../controllers/alertController.js'
import { requireAuth } from '../middleware/authMiddleware.js'
import { rejectQueryParams, validateObjectIdParams } from '../middleware/validateRequest.js'
import { asyncHandler } from '../utils/asyncHandler.js'

const router = Router()
router.get(['/', '/overdue'], requireAuth, rejectQueryParams, asyncHandler(getOverdueAlertsHandler))
router.post(
  '/:taskId/dismiss',
  requireAuth,
  rejectQueryParams,
  validateObjectIdParams('taskId'),
  asyncHandler(dismissAlertHandler),
)

export default router
