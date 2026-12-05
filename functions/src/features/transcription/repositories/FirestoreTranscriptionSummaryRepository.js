import { FirestoreAnswerRepository } from '../../../shared/repositories/FirestoreAnswerRepository.js'
import { TranscriptionSummary } from '../models/TranscriptionSummary.js'
import { FirestoreTranscriptionRepository } from './FirestoreTranscriptionRepository.js'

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
    this.answers = new FirestoreAnswerRepository(db)
    this.transcriptions = new FirestoreTranscriptionRepository(db)
  }

  /**
   * Read the answer and transcriptions and save a summary atomically. The
   * transaction locks what it reads, so a transcription deleted or re-run
   * concurrently is either seen by `work` or happens after the save.
   *
   * @param {(tx: {
   *   getAnswer: () => Promise<object|null>,
   *   getTranscriptions: (ids: string[]) => Promise<object[]>,
   *   save: (summary: TranscriptionSummary) => void,
   * }) => Promise<void>} work
   * @returns {Promise<void>}
   */
  async runTransaction(work) {
    await this.db.runTransaction(async (transaction) => {
      await work({
        getAnswer: async () => {
          const snap = await transaction.get(this.answers.doc(this.answersDocId))
          return snap.exists ? this.answers.fromFirestore(snap.data(), snap.id) : null
        },
        getTranscriptions: async (ids) => {
          if (ids.length === 0) return []
          const snaps = await transaction.getAll(
            ...ids.map((id) => this.transcriptions.doc(id)),
          )
          return snaps
            .filter((snap) => snap.exists)
            .map((snap) => this.transcriptions.fromFirestore(snap.data(), snap.id))
        },
        save: (summary) => {
          transaction.set(this.ref(summary.userDocId), summary.toFirestore())
        },
      })
    })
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
