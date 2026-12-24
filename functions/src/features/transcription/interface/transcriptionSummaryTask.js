import {
  admin,
  functions,
  requireAuth,
  validateRequest,
  mapHttpsError,
} from '../../../core/firebase/index.js'
import { taskQueue } from '../../../core/tasks/index.js'
import { FirestoreJobRepository } from '../../../core/repositories/FirestoreJobRepository.js'
import {
  FirestoreUserRepository,
  FirestoreAnswerRepository,
  FirestoreStudyRepository,
} from '../../../shared/repositories/index.js'
import { FirestoreTranscriptionRepository } from '../repositories/FirestoreTranscriptionRepository.js'
import { EnqueueTranscriptionSummaryService } from '../service/EnqueueTranscriptionSummaryService.js'
import { readSummaryModelConfig } from '../service/openRouterSummaryClient.js'
import { transcriptionSummaryTaskValidator } from '../validators/transcriptionSummaryTaskValidator.js'

/**
 * Callable entry point: authorises the caller and queues an AI summary of
 * the study's transcriptions. transcriptionSummaryTaskWorker generates it.
 */
export const transcriptionSummaryTask = functions.onCall({
  middlewares: [
    mapHttpsError(functions, 'Transcription summary failed'),
    requireAuth,
    validateRequest(transcriptionSummaryTaskValidator),
  ],
  handler: async (request) => {
    const db = admin.firestore()

    const service = new EnqueueTranscriptionSummaryService({
      answerRepository: new FirestoreAnswerRepository(db),
      userRepository: new FirestoreUserRepository(db),
      studyRepository: new FirestoreStudyRepository(db),
      transcriptionRepository: new FirestoreTranscriptionRepository(db),
      jobRepository: new FirestoreJobRepository(db),
      taskQueue: taskQueue('transcriptionSummaryTaskWorker'),
      FieldValue: admin.firestore.FieldValue,
      modelConfigured: Boolean(readSummaryModelConfig(process.env).apiKey),
    })

    return service.execute({
      uid: request.auth.uid,
      input: request.data || {},
    })
  },
})
