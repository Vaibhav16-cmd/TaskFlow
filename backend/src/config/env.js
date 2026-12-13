import dotenv from 'dotenv'
import AppError from '../utils/AppError.js'

dotenv.config({ quiet: true })

const VALID_NODE_ENVS = ['development', 'test', 'production']

function parseAllowedOrigins(rawClientUrl) {
  const raw = String(rawClientUrl).trim()
  return raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean)
}

/**
 * Validates and normalizes backend environment configuration.
 * - When `requireDatabase` or `requireJwt` is true (default for server startup),
 *   missing or placeholder credentials fail fast instead of running in a degraded state.
 */
export function loadEnvConfig(sourceEnv = process.env, options = {}) {
  const { requireDatabase = true, requireJwt = true } = options

  const nodeEnv = String(sourceEnv.NODE_ENV || 'development').trim()
  if (!VALID_NODE_ENVS.includes(nodeEnv)) {
    throw new AppError(
      `Invalid NODE_ENV "${nodeEnv}". Expected one of: ${VALID_NODE_ENVS.join(', ')}.`,
      500,
      'CONFIG_ERROR',
    )
  }

  const parsedPort = Number.parseInt(sourceEnv.PORT ?? '5000', 10)
  if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
    throw new AppError(
      'PORT must be a valid integer between 1 and 65535.',
      500,
      'CONFIG_ERROR',
    )
  }

  const mongodbUri = String(sourceEnv.MONGODB_URI || '').trim()
  if (requireDatabase) {
    if (!mongodbUri) {
      throw new AppError(
        'MONGODB_URI is required. Configure backend/.env before starting the server.',
        500,
        'CONFIG_ERROR',
      )
    }
    if (
      !/^mongodb(\+srv)?:\/\//.test(mongodbUri) ||
      mongodbUri.includes('<db_username>') ||
      mongodbUri.includes('<db_password>') ||
      mongodbUri.includes('<cluster-host>')
    ) {
      throw new AppError(
        'MONGODB_URI contains placeholder values or an invalid scheme. Replace placeholders in backend/.env with your MongoDB connection string.',
        500,
        'CONFIG_ERROR',
      )
    }
  }

  const jwtSecret = String(sourceEnv.JWT_SECRET || '').trim()
  if (requireJwt) {
    if (!jwtSecret) {
      throw new AppError(
        'JWT_SECRET is required. Configure a strong secret in backend/.env.',
        500,
        'CONFIG_ERROR',
      )
    }
    if (
      jwtSecret === 'replace_with_a_secure_random_32_plus_character_secret' ||
      jwtSecret.length < 24
    ) {
      throw new AppError(
        'JWT_SECRET must be a non-placeholder secret of at least 24 characters.',
        500,
        'CONFIG_ERROR',
      )
    }
  }

  const jwtExpiresIn = String(sourceEnv.JWT_EXPIRES_IN || '7d').trim() || '7d'
  const isProduction = nodeEnv === 'production'
  const allowedOrigins = parseAllowedOrigins(
    sourceEnv.CLIENT_URL || (isProduction ? '' : 'http://localhost:5173'),
  )

  if (isProduction) {
    if (allowedOrigins.length === 0) {
      throw new AppError(
        'CLIENT_URL is required in production for restricted CORS access.',
        500,
        'CONFIG_ERROR',
      )
    }

    const invalidOrigin = allowedOrigins.some((origin) => {
      if (origin.includes('*') || !URL.canParse(origin)) return true
      const url = new URL(origin)
      return !['http:', 'https:'].includes(url.protocol) || url.origin !== origin
    })
    if (invalidOrigin) {
      throw new AppError(
        'CLIENT_URL must contain exact HTTP or HTTPS origins in production.',
        500,
        'CONFIG_ERROR',
      )
    }
  }

  return Object.freeze({
    nodeEnv,
    isProduction,
    isTest: nodeEnv === 'test',
    port: parsedPort,
    mongodbUri,
    jwtSecret,
    jwtExpiresIn,
    clientOrigins: allowedOrigins,
  })
}
