/**
 * Base URL for the remote browser-signal capture host.
 * @returns {string}
 */
export function browserSignalCaptureBaseUrl() {
  const enabled = process.env.VUE_APP_BROWSER_SIGNAL_CAPTURE_ENABLED === 'true'
  if (!enabled) return ''
  const base = (process.env.VUE_APP_BROWSER_SIGNAL_CAPTURE_URL || '').trim()
  if (!base) return ''
  return base.replace(/\/+$/, '')
}

/**
 * Build the URL opened for a task with mouse tracking.
 *
 * Preview omits the token so the capture host only logs locally.
 *
 * @param {object} params
 * @param {string} params.taskLinkUrl
 * @param {boolean} params.hasMouseTracking
 * @param {boolean} [params.preview=false]
 * @param {string} [params.token]
 * @param {string} [params.captureSessionId]
 * @param {string} [params.studyId]
 * @param {number} [params.taskIndex]
 * @returns {string}
 */
export function buildBrowserSignalCaptureOpenUrl({
  taskLinkUrl,
  hasMouseTracking,
  preview = false,
  token = '',
  captureSessionId = '',
  studyId = '',
  taskIndex,
}) {
  if (!taskLinkUrl) return ''
  const captureBase = browserSignalCaptureBaseUrl()
  if (!captureBase || !hasMouseTracking) return taskLinkUrl

  const params = new URLSearchParams()
  params.set('url', taskLinkUrl)
  if (!preview && token && captureSessionId) {
    params.set('token', token)
    params.set('captureSessionId', captureSessionId)
    if (studyId) params.set('studyId', studyId)
    if (Number.isInteger(taskIndex) && taskIndex >= 0) {
      params.set('taskIndex', String(taskIndex))
    }
  }
  return `${captureBase}/?${params.toString()}`
}
