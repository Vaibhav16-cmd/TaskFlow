import { Router } from 'express'
import authRoutes from './authRoutes.js'
import healthRoutes from './healthRoutes.js'
import projectRoutes from './projectRoutes.js'
import taskRoutes from './taskRoutes.js'
import userRoutes from './userRoutes.js'

const apiRouter = Router()

apiRouter.use('/health', healthRoutes)
apiRouter.use('/auth', authRoutes)
apiRouter.use('/users', userRoutes)
apiRouter.use('/projects', projectRoutes)
apiRouter.use('/tasks', taskRoutes)

export default apiRouter
