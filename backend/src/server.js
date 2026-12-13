import { createApp } from './app.js'
import { connectDatabase, disconnectDatabase } from './config/db.js'
import { loadEnvConfig } from './config/env.js'

async function startServer() {
  let config
  try {
    // Fail fast if MONGODB_URI or JWT_SECRET is missing or left as a placeholder.
    // Never silently fall back to mock mode when the database is unavailable.
    config = loadEnvConfig(process.env, {
      requireDatabase: true,
      requireJwt: true,
    })
  } catch (configError) {
    console.error(`[startup] Configuration error: ${configError.message}`)
    process.exit(1)
  }

  try {
    await connectDatabase(config.mongodbUri)
  } catch (dbError) {
    console.error(`[startup] ${dbError.message}`)
    process.exit(1)
  }

  const app = createApp({ clientOrigins: config.clientOrigins })
  const host = config.isProduction ? '0.0.0.0' : undefined
  const server = app.listen(config.port, host, () => {
    console.log(
      `[server] TaskFlow API listening on port ${config.port} (${config.nodeEnv})`,
    )
  })

  let isShuttingDown = false
  const shutdownGracefully = async (signal) => {
    if (isShuttingDown) return
    isShuttingDown = true
    console.log(`[server] Received ${signal}. Starting graceful shutdown...`)

    server.close(async () => {
      try {
        await disconnectDatabase()
        console.log('[server] HTTP server and MongoDB connection closed cleanly.')
        process.exit(0)
      } catch (closeErr) {
        console.error(
          '[server] Error while closing MongoDB connection:',
          closeErr?.message,
        )
        process.exit(1)
      }
    })

    // Force exit if connections hang past 10 seconds
    setTimeout(() => {
      console.error('[server] Forced shutdown after 10s timeout.')
      process.exit(1)
    }, 10000).unref()
  }

  process.on('SIGINT', () => shutdownGracefully('SIGINT'))
  process.on('SIGTERM', () => shutdownGracefully('SIGTERM'))
}

startServer()
