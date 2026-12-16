import MultimodalSentiment from '@/ai/multimodalSentiment/MultimodalSentiment'
import Controller from '@/app/plugins/firebase/FirebaseFirestoreRepository'

const COLLECTION = 'multimodalSentiment'

/**
 * Client access to per-user/per-task Architecture B documents.
 */
export default class MultimodalSentimentController extends Controller {
  /**
   * @param {string} id
   * @returns {Promise<MultimodalSentiment|null>}
   */
  async getById(id) {
    if (!id) return null
    const snap = await super.readOne(COLLECTION, id)
    if (!snap.exists()) return null
    return MultimodalSentiment.fromFirestore(snap.data(), snap.id)
  }
}
