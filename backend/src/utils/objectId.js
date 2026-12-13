import mongoose from 'mongoose'

/** Return the canonical spelling of a valid MongoDB ObjectId, or null. */
export function normalizeObjectId(value) {
  if (value instanceof mongoose.Types.ObjectId) return value.toHexString()
  if (typeof value !== 'string') return null
  const text = value.trim()
  return /^[a-f\d]{24}$/i.test(text) ? text.toLowerCase() : null
}
