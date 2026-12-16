import { FirebaseFunctionsController } from '@/app/plugins/firebase/FirebaseFunctionsService'

/**
 * Enqueues task-level Architecture B (multimodal) sentiment analysis.
 * The Cloud Tasks worker persists the result.
 *
 * @param {Object} payload
 * @param {string} payload.answersDocId
 * @param {string} payload.userDocId
 * @param {string|number} payload.taskId
 * @param {string} [payload.studyId]
 * @returns {Promise<{ status: 'queued', jobId: string, jobDocId: string }>}
 */
export async function analyzeMultimodalSentimentTask(payload) {
  const response = await FirebaseFunctionsController.callHttpsCallableFunction(
    'multimodalSentimentTask',
    payload,
  )
  return response?.data ?? response
}

/**
 * Delete a multimodal sentiment document and clear the task pointer.
 *
 * @param {Object} payload
 * @param {string} payload.multimodalSentimentDocId
 * @param {string} [payload.studyId]
 * @returns {Promise<{
 *   id: string,
 *   answersDocId: string,
 *   userDocId: string,
 *   taskId: string,
 *   multimodalSentimentDocId: string|null,
 * }>}
 */
export async function deleteMultimodalSentiment(payload) {
  const response = await FirebaseFunctionsController.callHttpsCallableFunction(
    'multimodalSentimentDelete',
    payload,
  )
  return response?.data ?? response
}

/**
 * Delete all multimodal sentiment documents for a user answer.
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
export async function deleteMultimodalSentimentsByUser(payload) {
  const response = await FirebaseFunctionsController.callHttpsCallableFunction(
    'multimodalSentimentDeleteByUser',
    payload,
  )
  return response?.data ?? response
}
