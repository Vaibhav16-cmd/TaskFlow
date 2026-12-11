import { Router } from 'express'
import { getUsers } from '../controllers/userController.js'
import { requireAuth } from '../middleware/authMiddleware.js'
import { asyncHandler } from '../utils/asyncHandler.js'

const router = Router()

router.get('/', requireAuth, asyncHandler(getUsers))

export default router
