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
import { DeleteUserMultimodalSentimentsService } from '../service/DeleteUserMultimodalSentimentsService.js'
import { multimodalSentimentDeleteByUserValidator } from '../validators/multimodalSentimentDeleteByUserValidator.js'

/**
 * Callable entry point: delete all multimodal sentiment documents for a user answer.
 */
export const multimodalSentimentDeleteByUser = functions.onCall({
  middlewares: [
    mapHttpsError(functions, 'Multimodal sentiment delete by user failed'),
    requireAuth,
    validateRequest(multimodalSentimentDeleteByUserValidator),
  ],
  handler: async (request) => {
    const db = admin.firestore()
    const input = request.data || {}

    const service = new DeleteUserMultimodalSentimentsService({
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
