import { fail } from '../../../core/errors.js'

const RATE_LIMIT_WINDOW_MS = 60_000
const RATE_LIMIT_MAX = 5

/** @type {Map<string, number[]>} */
const rateLimitBuckets = new Map()

/**
 * Rejects bursts of email requests for the same caller or recipient.
 *
 * @param {string} key
 */
export function assertEmailRateLimit(key) {
  const now = Date.now()
  const timestamps = (rateLimitBuckets.get(key) || []).filter(
    (timestamp) => now - timestamp < RATE_LIMIT_WINDOW_MS,
  )

  if (timestamps.length >= RATE_LIMIT_MAX) {
    fail('resource-exhausted', 'Too many email requests. Try again shortly.')
  }

  timestamps.push(now)
  rateLimitBuckets.set(key, timestamps)
}

/**
 * Clears in-memory buckets. Used by tests.
 */
export function resetEmailRateLimit() {
  rateLimitBuckets.clear()
}
