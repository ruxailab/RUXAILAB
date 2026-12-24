import {
  admin,
  functions,
  requireAuth,
  validateRequest,
  mapHttpsError,
} from '../../../core/firebase/index.js'
import { FirestoreJobRepository } from '../../../core/repositories/FirestoreJobRepository.js'
import { taskQueue } from '../../../core/tasks/index.js'
import {
  FirestoreUserRepository,
  FirestoreAnswerRepository,
  FirestoreStudyRepository,
} from '../../../shared/repositories/index.js'
import { FirestoreMultimodalSentimentRepository } from '../repositories/FirestoreMultimodalSentimentRepository.js'
import { AnalyzeMultimodalSentimentTaskService } from '../service/AnalyzeMultimodalSentimentTaskService.js'
import { EnqueueMultimodalSentimentTaskService } from '../service/EnqueueMultimodalSentimentTaskService.js'
import { multimodalSentimentTaskValidator } from '../validators/multimodalSentimentTaskValidator.js'

/**
 * Callable entry point: authenticates the caller and enqueues multimodal sentiment.
 * The Cloud Tasks worker performs the analysis.
 */
export const multimodalSentimentTask = functions.onCall({
  middlewares: [
    mapHttpsError(functions, 'Multimodal sentiment analysis failed'),
    requireAuth,
    validateRequest(multimodalSentimentTaskValidator),
  ],
  handler: async (request) => {
    const db = admin.firestore()
    const FieldValue = admin.firestore.FieldValue
    const input = request.data || {}

    const service = new AnalyzeMultimodalSentimentTaskService({
      userRepository: new FirestoreUserRepository(db),
      answerRepository: new FirestoreAnswerRepository(db),
      studyRepository: new FirestoreStudyRepository(db),
      multimodalSentimentRepository: new FirestoreMultimodalSentimentRepository(
        db,
      ),
      FieldValue,
      multimodalSentimentApiBaseUrl: process.env.MULTIMODAL_SENTIMENT_API_BASE_URL,
    })

    const ready = await service.resolveContext({
      uid: request.auth.uid,
      input,
    })

    const enqueueService = new EnqueueMultimodalSentimentTaskService({
      jobRepository: new FirestoreJobRepository(db),
      taskQueue: taskQueue('multimodalSentimentTaskWorker'),
      FieldValue,
    })

    return enqueueService.execute({
      uid: request.auth.uid,
      input: {
        answersDocId: ready.answersDocId,
        userDocId: ready.userDocId,
        taskId: ready.taskId,
        studyId: ready.studyId,
      },
    })
  },
})
