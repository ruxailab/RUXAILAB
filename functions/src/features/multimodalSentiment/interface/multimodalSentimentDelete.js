import {
  admin,
  functions,
  requireAuth,
  validateRequest,
  mapHttpsError,
} from '../../../core/firebase/index.js'
import {
  FirestoreUserRepository,
  FirestoreAnswerRepository,
  FirestoreStudyRepository,
} from '../../../shared/repositories/index.js'
import { FirestoreMultimodalSentimentRepository } from '../repositories/FirestoreMultimodalSentimentRepository.js'
import { DeleteMultimodalSentimentService } from '../service/DeleteMultimodalSentimentService.js'
import { multimodalSentimentDeleteValidator } from '../validators/multimodalSentimentDeleteValidator.js'

/**
 * Callable entry point: delete a multimodal sentiment document.
 */
export const multimodalSentimentDelete = functions.onCall({
  middlewares: [
    mapHttpsError(functions, 'Multimodal sentiment delete failed'),
    requireAuth,
    validateRequest(multimodalSentimentDeleteValidator),
  ],
  handler: async (request) => {
    const db = admin.firestore()
    const input = request.data || {}

    const service = new DeleteMultimodalSentimentService({
      userRepository: new FirestoreUserRepository(db),
      answerRepository: new FirestoreAnswerRepository(db),
      studyRepository: new FirestoreStudyRepository(db),
      multimodalSentimentRepository: new FirestoreMultimodalSentimentRepository(
        db,
      ),
    })

    return service.execute({ uid: request.auth.uid, input })
  },
})
