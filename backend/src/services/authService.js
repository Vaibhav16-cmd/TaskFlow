import { EMAIL_REGEX } from '../constants/domainConstants.js'
import { sanitizeUser } from '../middleware/authMiddleware.js'
import User from '../models/User.js'
import AppError from '../utils/AppError.js'
import { signAccessToken } from '../utils/jwtUtils.js'
import { verifyPassword } from '../utils/passwordUtils.js'

// Precomputed 10-round bcrypt dummy hash used when an email is not found to reduce timing enumeration
const DUMMY_BCRYPT_HASH =
  '$2b$10$CwTycUXWue0Thq9StjUM0uJ8p9rG1mB6hY7xS5fK2vL4nQ8wZ1aCe'

export async function loginWithEmailAndPassword(payload = {}) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError(
      'Request body must be a valid JSON object.',
      400,
      'VALIDATION_ERROR',
    )
  }

  const rawEmail = payload.email
  const rawPassword = payload.password

  if (typeof rawEmail !== 'string' || typeof rawPassword !== 'string') {
    throw new AppError(
      'Email and password are required and must be strings.',
      400,
      'VALIDATION_ERROR',
    )
  }

  const normalizedEmail = rawEmail.trim().toLowerCase()
  if (!normalizedEmail || !rawPassword) {
    throw new AppError(
      'Email and password are required.',
      400,
      'VALIDATION_ERROR',
    )
  }

  if (!EMAIL_REGEX.test(normalizedEmail)) {
    throw new AppError(
      'Enter a valid email address.',
      400,
      'VALIDATION_ERROR',
    )
  }

  const user = await User.findOne({ email: normalizedEmail }).select(
    '+passwordHash',
  )

  if (!user) {
    await verifyPassword(rawPassword, DUMMY_BCRYPT_HASH)
    throw new AppError(
      'Invalid email or password.',
      401,
      'INVALID_CREDENTIALS',
    )
  }

  const passwordMatches = await verifyPassword(rawPassword, user.passwordHash)
  if (!passwordMatches) {
    throw new AppError(
      'Invalid email or password.',
      401,
      'INVALID_CREDENTIALS',
    )
  }

  const token = signAccessToken(user)
  return {
    token,
    user: sanitizeUser(user),
  }
}
