import bcrypt from 'bcryptjs'
import AppError from './AppError.js'

const DEFAULT_SALT_ROUNDS = 10

export async function hashPassword(
  plainPassword,
  saltRounds = DEFAULT_SALT_ROUNDS,
) {
  const raw = typeof plainPassword === 'string' ? plainPassword : ''
  if (raw.length < 8) {
    throw new AppError(
      'Password must be at least 8 characters long.',
      400,
      'VALIDATION_ERROR',
    )
  }
  return bcrypt.hash(raw, saltRounds)
}

export async function verifyPassword(plainPassword, passwordHash) {
  if (
    typeof plainPassword !== 'string' ||
    !plainPassword ||
    typeof passwordHash !== 'string' ||
    !passwordHash
  ) {
    return false
  }
  return bcrypt.compare(plainPassword, passwordHash)
}
