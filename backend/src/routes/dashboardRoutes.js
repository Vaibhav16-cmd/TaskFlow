import { Router } from 'express'
import { getDashboardHandler } from '../controllers/dashboardController.js'
import { requireAuth } from '../middleware/authMiddleware.js'
import { rejectQueryParams } from '../middleware/validateRequest.js'
import { asyncHandler } from '../utils/asyncHandler.js'

const router = Router()
router.get('/', requireAuth, rejectQueryParams, asyncHandler(getDashboardHandler))

export default router
