const statusPresentation = {
  active: { color: 'success', icon: 'mdi-play-circle', text: 'Active' },
  completed: { color: 'success', icon: 'mdi-check-circle', text: 'Completed' },
  finished: { color: 'success', icon: 'mdi-check-circle', text: 'Finished' },
  success: { color: 'success', icon: 'mdi-check-circle', text: 'Success' },
  pass: { color: 'success', icon: 'mdi-check-circle', text: 'Pass' },
  accepted: { color: 'success', icon: 'mdi-check-circle', text: 'Accepted' },
  submitted: { color: 'success', icon: 'mdi-check-circle', text: 'Submitted' },
  inactive: { color: 'error', icon: 'mdi-pause-circle', text: 'Inactive' },
  failed: { color: 'error', icon: 'mdi-close-circle', text: 'Failed' },
  error: { color: 'error', icon: 'mdi-alert-circle', text: 'Error' },
  fail: { color: 'error', icon: 'mdi-close-circle', text: 'Fail' },
  rejected: { color: 'error', icon: 'mdi-close-circle', text: 'Rejected' },
  expired: { color: 'error', icon: 'mdi-clock-alert', text: 'Expired' },
  pending: { color: 'warning', icon: 'mdi-clock-outline', text: 'Pending' },
  'in-progress': {
    color: 'warning',
    icon: 'mdi-progress-clock',
    text: 'In Progress',
  },
  warning: { color: 'warning', icon: 'mdi-alert', text: 'Warning' },
  invited: { color: 'warning', icon: 'mdi-email-outline', text: 'Invited' },
  'not-active': {
    color: 'warning',
    icon: 'mdi-pause-circle',
    text: 'Not Active',
  },
  info: { color: 'info', icon: 'mdi-information', text: 'Info' },
  draft: { color: 'info', icon: 'mdi-file-document-outline', text: 'Draft' },
  upcoming: { color: 'info', icon: 'mdi-calendar-clock', text: 'Upcoming' },
  cancelled: { color: 'error', icon: 'mdi-cancel', text: 'Cancelled' },
  processing: {
    color: 'warning',
    icon: 'mdi-progress-clock',
    text: 'Processing',
  },
  queued: { color: 'info', icon: 'mdi-clock-outline', text: 'Queued' },
  open: { color: 'info', icon: 'mdi-progress-clock', text: 'Open' },
}

function lookupStatus(status) {
  const key = String(status).trim().toLowerCase().replace(/_/g, '-')
  return Object.hasOwn(statusPresentation, key)
    ? statusPresentation[key]
    : undefined
}

export const getStatusColor = (status) => {
  if (status === true) return 'success'
  if (status === false) return 'error'
  return lookupStatus(status)?.color ?? 'grey'
}

export const getStatusIcon = (status) => {
  if (status === true) return 'mdi-check-circle'
  if (status === false) return 'mdi-close-circle'
  return lookupStatus(status)?.icon ?? 'mdi-help-circle'
}

export const getStatusText = (status) => {
  if (status === true) return 'Accepted'
  if (status === false) return 'Pending'
  const fallback =
    typeof status === 'string'
      ? status.trim() || 'Pending'
      : (status ?? 'Pending')
  return lookupStatus(status)?.text ?? fallback
}
