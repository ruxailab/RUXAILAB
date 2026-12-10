import { admin, functions } from '../../../core/firebase/index.js'
import { FirestoreJobRepository } from '../../../core/repositories/FirestoreJobRepository.js'
import { runQueuedJob } from '../../../core/tasks/index.js'
import {
  FirestoreUserRepository,
  FirestoreAnswerRepository,
  FirestoreStudyRepository,
} from '../../../shared/repositories/index.js'
import { FirestoreTranscriptionRepository } from '../repositories/FirestoreTranscriptionRepository.js'
import { FirestoreTranscriptionSummaryRepository } from '../repositories/FirestoreTranscriptionSummaryRepository.js'
import { GenerateTranscriptionSummaryService } from '../service/GenerateTranscriptionSummaryService.js'
import {
  createOpenRouterSummaryClient,
  readSummaryModelConfig,
} from '../service/openRouterSummaryClient.js'

const MAX_ATTEMPTS = 3

/**
 * Cloud Tasks worker for transcriptionSummaryTask.
 */
export const transcriptionSummaryTaskWorker = functions.onTaskDispatched({
  options: {
    timeoutSeconds: 540,
    memory: '512MiB',
    retryConfig: {
      maxAttempts: MAX_ATTEMPTS,
      minBackoffSeconds: 30,
    },
    rateLimits: {
      maxConcurrentDispatches: 2,
    },
  },
  handler: async (request) => {
    const data = request.data || {}
    const { uid, jobId, answersDocId, studyId, userDocId, locale } = data
    const input = { answersDocId, studyId, userDocId, locale }
    const db = admin.firestore()
    const FieldValue = admin.firestore.FieldValue

    await runQueuedJob({
      repository: new FirestoreJobRepository(db),
      FieldValue,
      jobDocId: jobId,
      jobId,
      retryCount: request.retryCount ?? 0,
      maxAttempts: MAX_ATTEMPTS,
      failureMessage: 'Transcription summary failed',
      work: () => {
        const service = new GenerateTranscriptionSummaryService({
          answerRepository: new FirestoreAnswerRepository(db),
          userRepository: new FirestoreUserRepository(db),
          studyRepository: new FirestoreStudyRepository(db),
          transcriptionRepository: new FirestoreTranscriptionRepository(db),
          summaryRepository: new FirestoreTranscriptionSummaryRepository(
            db,
            input.answersDocId,
          ),
          modelClient: createOpenRouterSummaryClient(
            readSummaryModelConfig(process.env),
          ),
          FieldValue,
          directCharBudget: process.env.TRANSCRIPTION_SUMMARY_DIRECT_CHAR_BUDGET,
          concurrency: process.env.TRANSCRIPTION_SUMMARY_CONCURRENCY,
        })
        return service.execute({ uid, input })
      },
      resultFields: (result) => ({
        strategy: result?.strategy ?? null,
        participantCount: result?.participantCount ?? 0,
      }),
    })
  },
})
