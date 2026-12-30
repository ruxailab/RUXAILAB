import { fail } from '../../../core/errors.js'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * @param {unknown} email
 * @returns {string}
 */
export function normalizeEmail(email) {
  return String(email || '')
    .trim()
    .toLowerCase()
}

/**
 * @param {unknown} email
 * @returns {string}
 */
export function assertValidEmail(email) {
  const normalized = normalizeEmail(email)
  if (!EMAIL_PATTERN.test(normalized)) {
    fail('invalid-argument', 'A valid recipient email is required')
  }
  return normalized
}

/**
 * @param {unknown} attachments
 */
export function assertNoAttachments(attachments) {
  if (attachments == null) return
  if (!Array.isArray(attachments) || attachments.length > 0) {
    fail('invalid-argument', 'Attachments are not allowed')
  }
}

/**
 * Allows only http(s) URLs that share the configured SITE_URL origin.
 *
 * @param {unknown} url
 * @param {string} siteUrl
 * @returns {string}
 */
export function assertSafeAppUrl(url, siteUrl) {
  if (!siteUrl) {
    fail('failed-precondition', 'SITE_URL is not configured')
  }

  let parsedUrl
  let parsedSite
  try {
    parsedUrl = new URL(String(url || siteUrl))
    parsedSite = new URL(siteUrl)
  } catch {
    fail('invalid-argument', 'Invalid application URL')
  }

  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    fail('invalid-argument', 'Invalid application URL')
  }

  if (parsedUrl.origin !== parsedSite.origin) {
    fail('invalid-argument', 'URL must belong to SITE_URL')
  }

  return parsedUrl.toString()
}

/**
 * @param {object} auth
 */
export function assertAuthenticatedCaller(auth) {
  if (!auth?.uid) {
    fail('unauthenticated', 'Authentication is required')
  }
  if (auth?.token?.firebase?.sign_in_provider === 'anonymous') {
    fail('permission-denied', 'Anonymous users cannot send emails')
  }
}

/**
 * @param {object} auth
 * @param {string} recipient
 */
export function assertRecipientMatchesCaller(auth, recipient) {
  const callerEmail = normalizeEmail(auth?.token?.email)
  if (!callerEmail || callerEmail !== recipient) {
    fail('permission-denied', 'Recipient must match the authenticated account')
  }
}
