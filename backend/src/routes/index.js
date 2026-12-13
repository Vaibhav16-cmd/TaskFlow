import { Router } from 'express'
import alertRoutes from './alertRoutes.js'
import authRoutes from './authRoutes.js'
import dashboardRoutes from './dashboardRoutes.js'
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
apiRouter.use('/dashboard', dashboardRoutes)
apiRouter.use('/alerts', alertRoutes)

export default apiRouter
