import jwt from 'jsonwebtoken'
import { loadEnvConfig } from '../config/env.js'
import AppError from './AppError.js'

const JWT_ALGORITHM = 'HS256'

/**
 * Signs a short-payload JWT access token containing only the user's MongoDB `_id` (`sub`).
 * Note: Role and permissions are always resolved from MongoDB on each authenticated request
 * rather than trusted from token claims.
 */
export function signAccessToken(user, envOverrides = null) {
  if (!user || !user._id) {
    throw new AppError(
      'Cannot issue access token without a valid user identifier.',
      500,
      'TOKEN_ISSUE_ERROR',
    )
  }

  const config = envOverrides || loadEnvConfig(process.env, {
    requireDatabase: false,
    requireJwt: true,
  })

  return jwt.sign(
    {
      sub: String(user._id),
    },
    config.jwtSecret,
    {
      algorithm: JWT_ALGORITHM,
      expiresIn: config.jwtExpiresIn,
    },
  )
}

/**
 * Verifies a JWT access token signature, algorithm, and expiration.
 */
export function verifyAccessToken(token, envOverrides = null) {
  if (typeof token !== 'string' || !token.trim()) {
    throw new AppError(
      'Authentication token is required.',
      401,
      'AUTH_REQUIRED',
    )
  }

  const config = envOverrides || loadEnvConfig(process.env, {
    requireDatabase: false,
    requireJwt: true,
  })

  try {
    return jwt.verify(token, config.jwtSecret, {
      algorithms: [JWT_ALGORITHM],
    })
  } catch (err) {
    if (err?.name === 'TokenExpiredError') {
      throw new AppError(
        'Authentication token has expired. Please sign in again.',
        401,
        'TOKEN_EXPIRED',
      )
    }
    throw new AppError(
      'Invalid authentication token.',
      401,
      'INVALID_TOKEN',
    )
  }
}
