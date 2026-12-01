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
import { FirestoreBrowserSignalSessionRepository } from '../repositories/FirestoreBrowserSignalSessionRepository.js'
import { DeleteUserBrowserSignalsService } from '../service/DeleteUserBrowserSignalsService.js'
import { browserSignalDeleteByUserValidator } from '../validators/browserSignalValidators.js'

/**
 * Callable entry point: delete browser-signal sessions and NDJSON files for a
 * participant report.
 */
export const browserSignalDeleteByUser = functions.onCall({
  middlewares: [
    mapHttpsError(functions, 'Browser signal delete by user failed'),
    requireAuth,
    validateRequest(browserSignalDeleteByUserValidator),
  ],
  handler: async (request) => {
    const db = admin.firestore()
    const service = new DeleteUserBrowserSignalsService({
      userRepository: new FirestoreUserRepository(db),
      answerRepository: new FirestoreAnswerRepository(db),
      studyRepository: new FirestoreStudyRepository(db),
      sessionRepository: new FirestoreBrowserSignalSessionRepository(db),
      storage: admin.storage(),
    })

    return service.execute({
      uid: request.auth.uid,
      input: request.data || {},
    })
  },
})
