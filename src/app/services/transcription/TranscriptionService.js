import { FirebaseFunctionsController } from '@/app/plugins/firebase/FirebaseFunctionsService'

/**
 * Enqueues task-level transcription. The Cloud Tasks worker persists the result.
 *
 * @param {Object} payload
 * @param {string} payload.answersDocId
 * @param {string} payload.userDocId
 * @param {string|number} payload.taskId
 * @param {'whisper'|'openai'} payload.provider
 * @param {string} [payload.model]
 * @param {string} [payload.studyId]
 * @returns {Promise<{ status: 'queued', jobId: string, jobDocId: string }>}
 */
export async function transcribeTask(payload) {
  const response = await FirebaseFunctionsController.callHttpsCallableFunction(
    'transcriptionTask',
    payload,
  )
  return response?.data ?? response
}

/**
 * Queues an AI summary of the study's transcriptions, or of one participant's
 * when userDocId is given. A pending request for the same scope is reused.
 *
 * @param {Object} payload
 * @param {string} payload.answersDocId
 * @param {string} [payload.studyId]
 * @param {string} [payload.userDocId]
 * @param {string} [payload.locale]
 * @returns {Promise<{ status: 'queued'|'processing', jobId: string, jobDocId: string, reused: boolean }>}
 */
export async function requestTranscriptionSummary(payload) {
  const response = await FirebaseFunctionsController.callHttpsCallableFunction(
    'transcriptionSummaryTask',
    payload,
  )
  return response?.data ?? response
}

/**
 * Delete a transcription document and rebuild answer-level analytics.
 *
 * @param {Object} payload
 * @param {string} payload.transcriptionId
 * @param {string} [payload.studyId]
 * @returns {Promise<{
 *   id: string,
 *   answersDocId: string,
 *   userDocId: string,
 *   taskId: string,
 *   transcriptionDocId: string|null,
 * }>}
 */
export async function deleteTranscription(payload) {
  const response = await FirebaseFunctionsController.callHttpsCallableFunction(
    'transcriptionDelete',
    payload,
  )
  return response?.data ?? response
}

/**
 * Delete all transcription documents for a user answer and rebuild analytics.
 *
 * @param {Object} payload
 * @param {string} payload.answersDocId
 * @param {string} payload.userDocId
 * @param {string} [payload.studyId]
 * @returns {Promise<{
 *   deletedCount: number,
 *   answersDocId: string,
 *   userDocId: string,
 * }>}
 */
export async function deleteTranscriptionsByUser(payload) {
  const response = await FirebaseFunctionsController.callHttpsCallableFunction(
    'transcriptionDeleteByUser',
    payload,
  )
  return response?.data ?? response
}
