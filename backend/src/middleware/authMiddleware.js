import mongoose from 'mongoose'
import { ROLES } from '../constants/domainConstants.js'
import User from '../models/User.js'
import AppError from '../utils/AppError.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { verifyAccessToken } from '../utils/jwtUtils.js'

/**
 * Converts a Mongoose User document or lean object into a clean sanitized DTO
 * guaranteed never to include `passwordHash` or `__v`.
 */
export function sanitizeUser(userDoc) {
  if (!userDoc) return null
  const raw =
    typeof userDoc.toJSON === 'function' ? userDoc.toJSON() : { ...userDoc }

  return {
    _id: String(raw._id),
    name: raw.name,
    email: raw.email,
    role: raw.role,
    title: raw.title || '',
    avatarColor: raw.avatarColor || '#4F46E5',
    ...(raw.createdAt
      ? {
          createdAt:
            raw.createdAt instanceof Date
              ? raw.createdAt.toISOString()
              : raw.createdAt,
        }
      : {}),
    ...(raw.updatedAt
      ? {
          updatedAt:
            raw.updatedAt instanceof Date
              ? raw.updatedAt.toISOString()
              : raw.updatedAt,
        }
      : {}),
  }
}

/**
 * Extracts a strict `Bearer <token>` header value.
 * Rejects missing headers, non-Bearer schemes, empty tokens, or multi-part malformed headers.
 */
export function extractBearerToken(authorizationHeader) {
  if (
    typeof authorizationHeader !== 'string' ||
    !authorizationHeader.trim()
  ) {
    throw new AppError(
      'Authentication is required. Provide an Authorization: Bearer <token> header.',
      401,
      'AUTH_REQUIRED',
    )
  }

  const parts = authorizationHeader.trim().split(/\s+/)
  if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) {
    throw new AppError(
      'Malformed Authorization header. Expected format: Bearer <token>.',
      401,
      'INVALID_AUTH_HEADER',
    )
  }

  return parts[1]
}

/**
 * Authenticates requests via JWT and loads the canonical live User document from MongoDB.
 * Never trusts client-supplied `userId`, `actor`, or `role` fields from request bodies/queries/tokens.
 */
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = extractBearerToken(req.headers?.authorization)
  const decoded = verifyAccessToken(token)

  const subjectId = decoded?.sub ? String(decoded.sub).trim() : ''
  if (!subjectId || !mongoose.Types.ObjectId.isValid(subjectId)) {
    throw new AppError(
      'Invalid authentication token subject.',
      401,
      'INVALID_TOKEN',
    )
  }

  const storedUser = await User.findById(subjectId)
  if (!storedUser) {
    throw new AppError(
      'Authenticated user account no longer exists.',
      401,
      'USER_NOT_FOUND',
    )
  }

  req.user = sanitizeUser(storedUser)
  next()
})

/**
 * Role-based authorization middleware factory checking the database-loaded `req.user.role`.
 */
export function requireRole(...allowedRoles) {
  return function checkRole(req, _res, next) {
    if (!req.user || !req.user._id) {
      return next(
        new AppError('Authentication is required.', 401, 'AUTH_REQUIRED'),
      )
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          'You do not have permission to perform this operation.',
          403,
          'FORBIDDEN',
        ),
      )
    }

    return next()
  }
}

export const requireManager = requireRole(ROLES.MANAGER)

/**
 * Reusable project-access predicate:
 * - Managers can access all projects.
 * - Members can access only projects where `project.members` includes their `_id`.
 */
export function canUserAccessProject(project, user) {
  if (!project || !user || !user._id) return false
  if (user.role === ROLES.MANAGER) return true

  const userIdStr = String(user._id)
  const members = Array.isArray(project.members) ? project.members : []
  return members.some((member) => {
    const memberId = member?._id ? String(member._id) : String(member)
    return memberId === userIdStr
  })
}

export function assertProjectAccess(project, user) {
  if (!project) {
    throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND')
  }
  if (!canUserAccessProject(project, user)) {
    throw new AppError(
      'You do not have permission to access this project.',
      403,
      'FORBIDDEN',
    )
  }
}
