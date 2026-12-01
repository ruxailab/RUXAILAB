import { FirebaseFunctionsController } from '@/app/plugins/firebase/FirebaseFunctionsService'

/**
 * @param {string} functionName
 * @param {object} data
 */
async function call(functionName, data) {
  const response = await FirebaseFunctionsController.callHttpsCallableFunction(
    functionName,
    data,
  )
  return response?.data
}

/**
 * Mints a short-lived capture token for the current unmoderated task.
 *
 * @param {{
 *   studyId: string,
 *   answerId: string,
 *   taskIndex: number,
 *   taskId?: string|number
 * }} data
 * @returns {Promise<{
 *   token: string,
 *   captureSessionId: string,
 *   expiresAt: number,
 *   ingestUrl: string
 * }>}
 */
export function mintBrowserSignalToken(data) {
  return call('mintBrowserSignalToken', data)
}

/**
 * Delete browser-signal sessions and NDJSON artifacts for a participant report.
 *
 * @param {{
 *   answersDocId: string,
 *   userDocId: string,
 *   studyId?: string,
 * }} data
 * @returns {Promise<{
 *   deletedSessionCount: number,
 *   deletedFileCount: number,
 *   answersDocId: string,
 *   userDocId: string,
 * }>}
 */
export function deleteBrowserSignalsByUser(data) {
  return call('browserSignalDeleteByUser', data)
}
