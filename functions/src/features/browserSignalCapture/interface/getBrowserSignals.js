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
import { BrowserSignalStorageRepository } from '../repositories/BrowserSignalStorageRepository.js'
import { GetBrowserSignalsService } from '../service/GetBrowserSignalsService.js'
import { getBrowserSignalsValidator } from '../validators/browserSignalValidators.js'

/**
 * Callable entry point: read and parse browser signals for one participant
 * task. Restricted to study researchers (owner,Admin,Manager,super-admin).
 */
export const getBrowserSignals = functions.onCall({
  middlewares: [
    mapHttpsError(functions, 'Get browser signals failed'),
    requireAuth,
    validateRequest(getBrowserSignalsValidator),
  ],
  handler: async (request) => {
    const db = admin.firestore()
    const service = new GetBrowserSignalsService({
      userRepository: new FirestoreUserRepository(db),
      answerRepository: new FirestoreAnswerRepository(db),
      studyRepository: new FirestoreStudyRepository(db),
      sessionRepository: new FirestoreBrowserSignalSessionRepository(db),
      storageRepository: new BrowserSignalStorageRepository(admin.storage()),
    })

    return service.execute({
      uid: request.auth.uid,
      input: request.data || {},
    })
  },
})
