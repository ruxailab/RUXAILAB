import { fail } from '../../../core/errors.js'
import { mapProcessTaskResult } from './mapProcessTaskResult.js'

const HTTP_TIMEOUT_MS = 520_000

/**
 * Call the Architecture B API for one participant task.
 *
 * @param {object} params
 * @param {string} params.baseUrl
 * @param {string} params.studyId
 * @param {string} params.answersDocId
 * @param {string} params.userDocId
 * @param {string} params.taskId
 * @returns {Promise<object>} Mapped process_task DTO plus task aggregates.
 */
export async function processArchitectureB({
  baseUrl,
  studyId,
  answersDocId,
  userDocId,
  taskId,
}) {
  const response = await fetch(`${baseUrl}/process_task`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      study_id: studyId,
      answers_doc_id: answersDocId,
      user_doc_id: userDocId,
      task_id: String(taskId),
    }),
    signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
  })

  let payload = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }

  if (!response.ok) {
    fail(httpErrorCode(response.status), apiErrorMessage(payload, response.status))
  }

  if (!payload || typeof payload !== 'object') {
    fail('internal', 'Multimodal sentiment API returned an empty body')
  }

  return mapProcessTaskResult(payload)
}

function httpErrorCode(status) {
  if (status === 400) return 'invalid-argument'
  if (status === 404) return 'not-found'
  if (status === 412) return 'failed-precondition'
  if (status >= 500) return 'unavailable'
  return 'unavailable'
}

function apiErrorMessage(payload, status) {
  const message =
    (payload && typeof payload === 'object' && (payload.error || payload.message)) ||
    null
  if (typeof message === 'string' && message.trim()) {
    return `Multimodal sentiment API failed: ${message}`
  }
  return `Multimodal sentiment API failed (HTTP ${status})`
}
