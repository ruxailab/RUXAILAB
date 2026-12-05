import { TranscriptionSummary } from '../models/TranscriptionSummary.js'

export const TRANSCRIPTION_SUMMARY_DOC_ID = 'transcriptionSummary'

/**
 * Analytics document id for a study summary (no userDocId) or a participant summary.
 *
 * @param {string|null} [userDocId]
 * @returns {string}
 */
export const transcriptionSummaryDocId = (userDocId = null) =>
  userDocId
    ? `${TRANSCRIPTION_SUMMARY_DOC_ID}__${userDocId}`
    : TRANSCRIPTION_SUMMARY_DOC_ID

/**
 * Persistence for transcription summaries under answers/{answersDocId}/analytics.
 */
export class FirestoreTranscriptionSummaryRepository {
  /**
   * @param {FirebaseFirestore.Firestore} db
   * @param {string} answersDocId
   */
  constructor(db, answersDocId) {
    this.db = db
    this.answersDocId = answersDocId
  }

  /**
   * @param {string|null} userDocId
   * @returns {FirebaseFirestore.DocumentReference}
   */
  ref(userDocId = null) {
    return this.db.doc(
      `answers/${this.answersDocId}/analytics/${transcriptionSummaryDocId(userDocId)}`,
    )
  }

  /**
   * @param {string|null} [userDocId]
   * @returns {Promise<TranscriptionSummary|null>}
   */
  async get(userDocId = null) {
    const snap = await this.ref(userDocId).get()
    if (!snap.exists) return null
    return TranscriptionSummary.fromFirestore(snap.data())
  }

  /**
   * Replace the stored summary for its scope.
   *
   * @param {TranscriptionSummary} summary
   * @returns {Promise<void>}
   */
  async save(summary) {
    await this.ref(summary.userDocId).set(summary.toFirestore())
  }

  /**
   * Remove summaries that may quote a participant whose transcriptions
   * changed or were deleted: their own summary and the study summary.
   *
   * @param {string} userDocId
   * @returns {Promise<void>}
   */
  async invalidateForParticipant(userDocId) {
    await Promise.all([
      this.ref(userDocId).delete(),
      this.ref(null).delete(),
    ])
  }
}
