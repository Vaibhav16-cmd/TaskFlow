import mongoose from 'mongoose'
import AppError from '../utils/AppError.js'

mongoose.set('strictQuery', true)

const READY_STATE_MAP = Object.freeze({
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
})

let listenersRegistered = false
let isIntentionalDisconnect = false

/**
 * Extracts only the non-sensitive cluster host and database name for operator logs.
 * Never returns usernames, passwords, tokens, or query parameters.
 */
export function describeSafeMongoTarget(uri) {
  if (typeof uri !== 'string' || !uri.trim()) {
    return { host: 'unconfigured', database: 'unknown' }
  }

  try {
    // Strip credentials segment (<scheme>://<user>:<pass>@<rest>) before parsing
    const withoutScheme = uri.replace(/^mongodb(\+srv)?:\/\//, '')
    const atIndex = withoutScheme.lastIndexOf('@')
    const hostAndPath =
      atIndex >= 0 ? withoutScheme.slice(atIndex + 1) : withoutScheme
    const [rawHosts = 'unknown', rawPathAndQuery = ''] = hostAndPath.split('/')
    const firstHost = rawHosts.split(',')[0] || 'unknown'
    const dbName = rawPathAndQuery.split('?')[0] || 'default'

    return {
      host: firstHost,
      database: dbName,
    }
  } catch {
    return { host: 'redacted-host', database: 'unknown' }
  }
}

function attachConnectionListenersOnce() {
  if (listenersRegistered) return
  listenersRegistered = true

  mongoose.connection.on('error', (err) => {
    console.error('[db] Mongoose runtime connection error:', err?.message || 'Unknown database error')
  })

  mongoose.connection.on('disconnected', () => {
    if (!isIntentionalDisconnect && process.env.NODE_ENV !== 'test') {
      console.warn('[db] MongoDB connection disconnected.')
    }
  })
}

export async function connectDatabase(mongodbUri, options = {}) {
  const cleanUri = String(mongodbUri || '').trim()
  if (!cleanUri) {
    throw new AppError(
      'Cannot connect to MongoDB: MONGODB_URI is empty.',
      500,
      'DATABASE_CONFIG_ERROR',
    )
  }

  attachConnectionListenersOnce()
  isIntentionalDisconnect = false
  const target = describeSafeMongoTarget(cleanUri)

  try {
    const conn = await mongoose.connect(cleanUri, {
      serverSelectionTimeoutMS: options.serverSelectionTimeoutMS ?? 10000,
      connectTimeoutMS: options.connectTimeoutMS ?? 10000,
      socketTimeoutMS: options.socketTimeoutMS ?? 25000,
      maxPoolSize: options.maxPoolSize ?? 10,
    })

    if (!options.silent) {
      console.log(
        `[db] Connected to MongoDB (${target.host}/${conn.connection.name || target.database})`,
      )
    }

    return conn.connection
  } catch (error) {
    // Scrub any potential URI echo from upstream driver error messages
    const safeMessage = String(error?.message || 'Failed to connect to MongoDB').replace(
      /mongodb(\+srv)?:\/\/[^\s"']+/gi,
      '[REDACTED_MONGODB_URI]',
    )
    throw new AppError(
      `Database connection failed (${target.host}/${target.database}): ${safeMessage}`,
      503,
      'DATABASE_CONNECTION_FAILED',
    )
  }
}

export async function disconnectDatabase() {
  isIntentionalDisconnect = true
  if (mongoose.connection.readyState !== 0) {
    try {
      await mongoose.connection.close(true)
    } finally {
      await mongoose.disconnect().catch(() => {})
    }
  }
}

export function getDatabaseHealth() {
  const readyState = mongoose.connection.readyState
  const stateLabel = READY_STATE_MAP[readyState] || 'unknown'
  return {
    state: stateLabel,
    isConnected: readyState === 1,
  }
}
