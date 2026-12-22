import { FirebaseFunctionsController } from '@/app/plugins/firebase/FirebaseFunctionsService'

/**
 * Fetch parsed browser-signal capture for one participant task.
 *
 * @param {{
 *   answersDocId: string,
 *   userDocId: string,
 *   taskIndex: number,
 *   studyId?: string,
 * }} data
 * @returns {Promise<{
 *   taskIndex: number,
 *   storagePath: string|null,
 *   summary: {
 *     eventCount: number,
 *     clickCount: number,
 *     moveCount: number,
 *     durationMs: number,
 *     viewport: { w: number, h: number },
 *     sessionStartedAt: number|null,
 *   },
 *   events: object[],
 *   timeline: object[],
 *   heatmap: object[],
 * }>}
 */
export async function getBrowserSignals(data) {
  const response = await FirebaseFunctionsController.callHttpsCallableFunction(
    'getBrowserSignals',
    data,
  )
  return response?.data
}
