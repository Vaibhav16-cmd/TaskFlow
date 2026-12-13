import { normalizeObjectId } from '../utils/objectId.js'
import AppError from '../utils/AppError.js'

export function rejectQueryParams(req, _res, next) {
  if (Object.keys(req.query).length > 0) {
    return next(new AppError(
      'This endpoint does not accept query parameters.',
      400,
      'UNSUPPORTED_QUERY_PARAM',
    ))
  }
  return next()
}

/**
 * Middleware factory verifying that specified `req.params` keys are valid 24-hex MongoDB ObjectIds.
 */
export function validateObjectIdParams(...paramNames) {
  return function checkObjectIdParams(req, _res, next) {
    for (const paramName of paramNames) {
      const rawValue = req.params?.[paramName]
      const value = rawValue?.length === 24 ? normalizeObjectId(rawValue) : null
      if (!value) {
        return next(
          new AppError(
            `Invalid identifier provided for parameter "${paramName}".`,
            400,
            'INVALID_IDENTIFIER',
          ),
        )
      }
      req.params[paramName] = value
    }
    return next()
  }
}

/**
 * Middleware factory verifying that `req.body` is a JSON object containing non-empty required fields.
 */
export function requireBodyFields(...fieldNames) {
  return function checkRequiredBodyFields(req, _res, next) {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return next(
        new AppError(
          'Request body must be a valid JSON object.',
          400,
          'VALIDATION_ERROR',
        ),
      )
    }

    const missing = fieldNames.filter((field) => {
      const val = req.body[field]
      if (val === undefined || val === null) return true
      if (typeof val === 'string' && val.trim() === '') return true
      return false
    })

    if (missing.length > 0) {
      return next(
        new AppError(
          `Missing required field(s): ${missing.join(', ')}.`,
          400,
          'VALIDATION_ERROR',
          missing.map((field) => ({
            field,
            message: `${field} is required.`,
          })),
        ),
      )
    }

    return next()
  }
}
