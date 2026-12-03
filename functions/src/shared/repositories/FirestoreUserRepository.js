import { FirestoreCollectionRepository } from '../../core/repositories/FirestoreCollectionRepository.js'
import { FieldPath, FieldValue } from 'firebase-admin/firestore'

/**
 * Shared access to the `users` collection.
 */
export class FirestoreUserRepository extends FirestoreCollectionRepository {
  /**
   * @param {FirebaseFirestore.Firestore} db
   */
  constructor(db) {
    super('users', db)
  }

  /**
   * @param {string} uid
   * @returns {Promise<number|null>}
   */
  async getAccessLevel(uid) {
    const user = await this.get(uid)
    if (!user || user.accessLevel == null) return null
    return user.accessLevel
  }

  /**
   * @param {string} uid
   * @returns {Promise<boolean>}
   */
  async isSuperAdmin(uid) {
    const accessLevel = await this.getAccessLevel(uid)
    return accessLevel === 0
  }

  async removeStudyReferences(uid, studyId) {
    const ref = this.doc(uid)
    await this.db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref)
      if (!snapshot.exists) return
      transaction.update(
        ref,
        new FieldPath('myTests', studyId), FieldValue.delete(),
        new FieldPath('myAnswers', studyId), FieldValue.delete(),
      )
    })
  }
}
