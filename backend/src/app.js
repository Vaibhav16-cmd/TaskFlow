import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js'
import apiRouter from './routes/index.js'
import AppError from './utils/AppError.js'

/**
 * Creates and configures the Express application without opening a TCP listener
 * or initiating database connections, enabling fast isolated Supertest testing.
 */
export function createApp(options = {}) {
  const allowedOrigins = Array.isArray(options.clientOrigins)
    ? options.clientOrigins.map((o) => o.replace(/\/+$/, ''))
    : String(process.env.CLIENT_URL || 'http://localhost:5173')
        .split(',')
        .map((o) => o.trim().replace(/\/+$/, ''))
        .filter(Boolean)

  const app = express()
  app.disable('x-powered-by')

  // Security headers
  app.use(helmet())

  // Restricted CORS policy allowing configured frontend origin(s) and non-browser tools (curl/Supertest)
  app.use(
    cors({
      origin(requestOrigin, callback) {
        if (!requestOrigin) {
          return callback(null, true)
        }
        const normalizedOrigin = requestOrigin.replace(/\/+$/, '')
        if (allowedOrigins.includes(normalizedOrigin)) {
          return callback(null, true)
        }
        return callback(
          new AppError(
            'Origin is not permitted by CORS policy.',
            403,
            'CORS_NOT_ALLOWED',
          ),
        )
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      exposedHeaders: ['Content-Disposition', 'X-Exported-Count'],
    }),
  )

  // Bounded JSON payload parsing
  app.use(express.json({ limit: '256kb' }))

  // API routes
  app.use('/api', apiRouter)

  // Allow bespoke test routes during automated error-middleware testing
  if (typeof options.registerTestRoutes === 'function') {
    options.registerTestRoutes(app)
  }

  // Centralized 404 and error handling
  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}

export default createApp
