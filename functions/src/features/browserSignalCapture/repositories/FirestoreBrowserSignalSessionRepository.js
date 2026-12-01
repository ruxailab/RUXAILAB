import { FirestoreSubcollectionRepository } from '../../../core/repositories/FirestoreSubcollectionRepository.js'
import { BrowserSignalSession } from '../models/BrowserSignalSession.js'

/**
 * Persistence for `tests/{studyId}/browserSignalSessions/{captureSessionId}`.
 */
export class FirestoreBrowserSignalSessionRepository extends (
  FirestoreSubcollectionRepository
) {
  /**
   * @param {FirebaseFirestore.Firestore} db
   */
  constructor(db) {
    super(
      'tests',
      'browserSignalSessions',
      db,
      (data, id) => BrowserSignalSession.fromFirestore(data, id),
      (item) =>
        item instanceof BrowserSignalSession
          ? item.toFirestore()
          : item,
    )
  }

  /**
   * Lookup by plaintext token hash within a study is not indexed; callers
   * pass captureSessionId from the client/capture. This helper finds by
   * tokenHash across the study (small volume expected).
   *
   * @param {string} studyId
   * @param {string} tokenHash
   * @returns {Promise<BrowserSignalSession|null>}
   */
  async findByTokenHash(studyId, tokenHash) {
    const snap = await this.collection(studyId)
      .where('tokenHash', '==', tokenHash)
      .limit(1)
      .get()
    if (snap.empty) return null
    const doc = snap.docs[0]
    return BrowserSignalSession.fromFirestore(doc.data(), doc.id)
  }

  /**
   * List capture sessions for a participant within a study.
   * Optional answerDocId is filtered in memory to avoid a composite index.
   *
   * @param {string} studyId
   * @param {string} participantUid
   * @param {string} [answerDocId]
   * @returns {Promise<BrowserSignalSession[]>}
   */
  async listByParticipant(studyId, participantUid, answerDocId = null) {
    const snap = await this.collection(studyId)
      .where('participantUid', '==', participantUid)
      .get()
    const sessions = snap.docs.map((doc) =>
      BrowserSignalSession.fromFirestore(doc.data(), doc.id),
    )
    if (!answerDocId) return sessions
    return sessions.filter((session) => session.answerDocId === answerDocId)
  }

  /**
   * @param {string} studyId
   * @param {string[]} ids
   * @returns {Promise<number>}
   */
  async deleteMany(studyId, ids) {
    if (!ids?.length) return 0
    await Promise.all(ids.map((id) => this.delete(studyId, id)))
    return ids.length
  }
}
