/**
 * Status utilities for consistent status handling across components
 * Centralized status color and icon functions to eliminate duplication
 */

/**
 * Normalize status string for consistent dictionary lookups
 * Handles whitespace, case-insensitivity, and snake_case / kebab-case differences
 * @param {*} status - Raw status value
 * @returns {string} Normalized status key
 */
const normalizeStatusKey = (status) => {
  if (status === null || status === undefined) return ''
  return String(status)
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, '-')
}

/**
 * Get color for status values
 * @param {string|boolean} status - Status value
 * @returns {string} Vuetify color name
 */
export const getStatusColor = (status) => {
  // Handle boolean values
  if (status === true) return 'success'
  if (status === false) return 'error'
  if (status === null || status === undefined) return 'grey'

  const statusKey = normalizeStatusKey(status)
  if (!statusKey) return 'grey'

  const statusMap = {
    // Success states
    active: 'success',
    completed: 'success',
    finished: 'success',
    success: 'success',
    pass: 'success',
    accepted: 'success',
    submitted: 'success',
    open: 'success',
    done: 'success',

    // Error states
    inactive: 'error',
    failed: 'error',
    error: 'error',
    fail: 'error',
    rejected: 'error',
    expired: 'error',
    cancelled: 'error',
    canceled: 'error',

    // Warning states
    pending: 'warning',
    'in-progress': 'warning',
    warning: 'warning',
    invited: 'warning',
    'not-active': 'warning',
    processing: 'warning',
    queued: 'warning',
    waiting: 'warning',

    // Info states
    info: 'info',
    draft: 'info',
    upcoming: 'info',
    ended: 'info',
    closed: 'info',
  }

  return statusMap[statusKey] || 'grey'
}

/**
 * Get icon for status values
 * @param {string|boolean} status - Status value
 * @returns {string} Material Design Icon name
 */
export const getStatusIcon = (status) => {
  // Handle boolean values
  if (status === true) return 'mdi-check-circle'
  if (status === false) return 'mdi-close-circle'
  if (status === null || status === undefined) return 'mdi-help-circle'

  const statusKey = normalizeStatusKey(status)
  if (!statusKey) return 'mdi-help-circle'

  const iconMap = {
    // Success states
    active: 'mdi-play-circle',
    completed: 'mdi-check-circle',
    finished: 'mdi-check-circle',
    success: 'mdi-check-circle',
    pass: 'mdi-check-circle',
    accepted: 'mdi-check-circle',
    submitted: 'mdi-check-circle',
    open: 'mdi-play-circle',
    done: 'mdi-check-circle',

    // Error states
    inactive: 'mdi-pause-circle',
    failed: 'mdi-close-circle',
    error: 'mdi-alert-circle',
    fail: 'mdi-close-circle',
    rejected: 'mdi-close-circle',
    expired: 'mdi-clock-alert',
    cancelled: 'mdi-close-circle',
    canceled: 'mdi-close-circle',

    // Warning states
    pending: 'mdi-clock-outline',
    'in-progress': 'mdi-progress-clock',
    warning: 'mdi-alert',
    invited: 'mdi-email-outline',
    'not-active': 'mdi-pause-circle',
    processing: 'mdi-progress-clock',
    queued: 'mdi-clock-outline',
    waiting: 'mdi-clock-outline',

    // Info states
    info: 'mdi-information',
    draft: 'mdi-file-document-outline',
    upcoming: 'mdi-calendar-clock',
    ended: 'mdi-check-circle',
    closed: 'mdi-close-circle',
  }

  return iconMap[statusKey] || 'mdi-help-circle'
}

/**
 * Get text representation for status values
 * @param {string|boolean} status - Status value
 * @returns {string} Human readable status text
 */
export const getStatusText = (status) => {
  // Handle boolean values
  if (status === true) return 'Accepted'
  if (status === false) return 'Pending'
  if (status === null || status === undefined) return 'Pending'

  const trimmed = typeof status === 'string' ? status.trim() : String(status).trim()
  if (!trimmed) return 'Pending'

  const statusKey = normalizeStatusKey(trimmed)

  const textMap = {
    active: 'Active',
    completed: 'Completed',
    finished: 'Finished',
    upcoming: 'Upcoming',
    success: 'Success',
    pass: 'Pass',
    accepted: 'Accepted',
    submitted: 'Submitted',
    inactive: 'Inactive',
    failed: 'Failed',
    error: 'Error',
    fail: 'Fail',
    rejected: 'Rejected',
    expired: 'Expired',
    pending: 'Pending',
    'in-progress': 'In Progress',
    warning: 'Warning',
    invited: 'Invited',
    'not-active': 'Not Active',
    info: 'Info',
    draft: 'Draft',
    open: 'Open',
    done: 'Done',
    cancelled: 'Cancelled',
    canceled: 'Canceled',
    processing: 'Processing',
    queued: 'Queued',
    waiting: 'Waiting',
    ended: 'Ended',
    closed: 'Closed',
  }

  return textMap[statusKey] || trimmed
}
