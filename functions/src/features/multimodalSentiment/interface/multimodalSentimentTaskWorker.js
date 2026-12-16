import { admin, functions } from '../../../core/firebase/index.js'
import { FirestoreJobRepository } from '../../../core/repositories/FirestoreJobRepository.js'
import { runQueuedJob } from '../../../core/tasks/index.js'
import {
  FirestoreUserRepository,
  FirestoreAnswerRepository,
  FirestoreStudyRepository,
} from '../../../shared/repositories/index.js'
import { FirestoreMultimodalSentimentRepository } from '../repositories/FirestoreMultimodalSentimentRepository.js'
import { AnalyzeMultimodalSentimentTaskService } from '../service/AnalyzeMultimodalSentimentTaskService.js'
import { ProcessMultimodalSentimentTaskService } from '../service/ProcessMultimodalSentimentTaskService.js'

/**
 * Cloud Tasks worker for multimodalSentimentTask.
 */
export const multimodalSentimentTaskWorker = functions.onTaskDispatched({
  options: {
    timeoutSeconds: 540,
    memory: '512MiB',
    retryConfig: {
      maxAttempts: 3,
      minBackoffSeconds: 30,
    },
    rateLimits: {
      maxConcurrentDispatches: 1,
    },
  },
  handler: async (request) => {
    const data = request.data || {}
    const { uid, jobId, type: _type, ...input } = data
    const db = admin.firestore()
    const FieldValue = admin.firestore.FieldValue

    const processService = new ProcessMultimodalSentimentTaskService({
      analyzeService: new AnalyzeMultimodalSentimentTaskService({
        userRepository: new FirestoreUserRepository(db),
        answerRepository: new FirestoreAnswerRepository(db),
        studyRepository: new FirestoreStudyRepository(db),
        multimodalSentimentRepository:
          new FirestoreMultimodalSentimentRepository(db),
        FieldValue,
        multimodalSentimentApiBaseUrl:
          process.env.MULTIMODAL_SENTIMENT_API_BASE_URL,
      }),
    })

    await runQueuedJob({
      repository: new FirestoreJobRepository(db),
      FieldValue,
      jobDocId: jobId,
      jobId,
      retryCount: request.retryCount ?? 0,
      maxAttempts: 3,
      failureMessage: 'Multimodal sentiment analysis failed',
      work: () => processService.execute({ uid, input }),
      resultFields: (saved) => ({
        multimodalSentimentDocId: saved.multimodalSentimentDocId,
      }),
    })
  },
})
