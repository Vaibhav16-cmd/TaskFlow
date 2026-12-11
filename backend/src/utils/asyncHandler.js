/**
 * Wraps async Express route handlers and forwards rejected promises to `next(error)`.
 */
export function asyncHandler(handler) {
  return function wrappedAsyncHandler(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next)
  }
}
