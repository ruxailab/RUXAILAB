import { ref } from 'vue'

/**
 * Closing the live room and saving its results are separate writes. Keep the
 * completed steps and original snapshot for a retry in this facilitator view.
 */
export function useFocusGroupFinalization({
  closeRoom,
  captureRecord,
  saveRecord,
  finishScheduledSession,
}) {
  const finalizing = ref(false)
  const canRetryFinalization = ref(false)
  let roomClosed = false
  let record
  let saved = false
  let finished = false

  async function finalizeSession() {
    if (finalizing.value || finished) return false
    finalizing.value = true

    try {
      if (!roomClosed) {
        await closeRoom()
        roomClosed = true
      }
      if (!saved) {
        record ??= await captureRecord()
        await saveRecord(record)
        saved = true
        record = undefined
      }
      await finishScheduledSession()
      finished = true
      canRetryFinalization.value = false
      return true
    } catch (error) {
      canRetryFinalization.value = roomClosed
      throw error
    } finally {
      finalizing.value = false
    }
  }

  return { finalizing, canRetryFinalization, finalizeSession }
}
