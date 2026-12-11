import AppError from '../utils/AppError.js'

export function notFoundHandler(req, _res, next) {
  next(
    new AppError(
      `Route not found: ${req.method} ${req.originalUrl}`,
      404,
      'ROUTE_NOT_FOUND',
    ),
  )
}

export function errorHandler(err, _req, res, _next) {
  let statusCode = 500
  let code = 'INTERNAL_SERVER_ERROR'
  let message = 'An unexpected server error occurred.'
  let details = null

  if (err instanceof AppError || err?.isOperational) {
    statusCode = err.statusCode || err.status || 400
    code = err.code || 'BAD_REQUEST'
    message = err.message || 'Request could not be processed.'
    details = err.details ?? null
  } else if (
    err instanceof SyntaxError &&
    err.status === 400 &&
    Object.hasOwn(err, 'body')
  ) {
    statusCode = 400
    code = 'INVALID_JSON'
    message = 'Malformed JSON in request body.'
  } else if (err?.name === 'ValidationError' && err?.errors) {
    statusCode = 400
    code = 'VALIDATION_ERROR'
    const fieldErrors = Object.values(err.errors).map((item) => ({
      field: item.path,
      message: item.message,
    }))
    message =
      fieldErrors.map((f) => f.message).join(' ') || 'Validation failed.'
    details = fieldErrors
  } else if (err?.name === 'CastError') {
    statusCode = 400
    code = 'INVALID_IDENTIFIER'
    message = `Invalid identifier format for "${err.path}".`
  } else if (err?.code === 11000) {
    statusCode = 409
    code = 'DUPLICATE_RESOURCE'
    const duplicateFields = Object.keys(
      err.keyPattern || err.keyValue || {},
    )
    const primaryField = duplicateFields[0] || 'resource'
    message = `A record with this ${primaryField} already exists.`
    details = duplicateFields.length > 0 ? { fields: duplicateFields } : null
  } else if (err?.name === 'JsonWebTokenError') {
    statusCode = 401
    code = 'INVALID_TOKEN'
    message = 'Invalid authentication token.'
  } else if (err?.name === 'TokenExpiredError') {
    statusCode = 401
    code = 'TOKEN_EXPIRED'
    message = 'Authentication token has expired.'
  }

  // Never leak MongoDB connection strings or stack traces in JSON responses
  const safeMessage = String(message).replace(
    /mongodb(\+srv)?:\/\/[^\s"']+/gi,
    '[REDACTED_URI]',
  )

  res.status(statusCode).json({
    success: false,
    message: safeMessage,
    error: {
      code,
      message: safeMessage,
      ...(details ? { details } : {}),
    },
  })
}
