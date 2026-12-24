import { FirestoreCollectionRepository } from '../../../core/repositories/FirestoreCollectionRepository.js'
import { MultimodalSentiment } from '../models/MultimodalSentiment.js'

/**
 * Persistence for per-user/per-task Architecture B documents.
 *
 * @extends {FirestoreCollectionRepository<MultimodalSentiment>}
 */
export class FirestoreMultimodalSentimentRepository extends FirestoreCollectionRepository {
  /**
   * @param {FirebaseFirestore.Firestore} db
   */
  constructor(db) {
    super(
      'multimodalSentiment',
      db,
      (data, id) => MultimodalSentiment.fromFirestore(data, id),
      (item) => item.toFirestore(),
    )
  }

  /**
   * @param {string} answersDocId
   * @param {string} userDocId
   * @param {string|number} taskId
   * @returns {Promise<MultimodalSentiment[]>}
   */
  async listByAnswerUserTask(answersDocId, userDocId, taskId) {
    const snap = await this.collectionRef
      .where('answersDocId', '==', answersDocId)
      .where('userDocId', '==', userDocId)
      .where('taskId', '==', String(taskId))
      .get()

    return snap.docs.map((docSnap) =>
      this.fromFirestore(docSnap.data(), docSnap.id),
    )
  }

  /**
   * @param {string} answersDocId
   * @param {string} userDocId
   * @returns {Promise<MultimodalSentiment[]>}
   */
  async listByAnswerUser(answersDocId, userDocId) {
    const snap = await this.collectionRef
      .where('answersDocId', '==', answersDocId)
      .where('userDocId', '==', userDocId)
      .get()

    return snap.docs.map((docSnap) =>
      this.fromFirestore(docSnap.data(), docSnap.id),
    )
  }
}
