import { fail } from '../../../core/errors.js'
import { enqueueTaskJob } from '../../../core/tasks/index.js'
import { toMillis } from '../../../core/utils/index.js'
import { transcriptionSummaryDocId } from '../repositories/FirestoreTranscriptionSummaryRepository.js'
import { resolveSummaryContext } from './resolveSummaryContext.js'
import { collectSummaryPointers } from './transcriptSummaryInput.js'
import { resolveSummaryLocale } from './transcriptSummaryPrompt.js'

export const TRANSCRIPTION_SUMMARY_JOB_TYPE = 'transcriptionSummary'

// Longer than three 540s worker attempts plus retry backoff.
const STALE_PENDING_JOB_MS = 30 * 60 * 1000

/**
 * Queues a transcription summary, reusing a pending job for the same scope.
 */
export class EnqueueTranscriptionSummaryService {
  /**
   * @param {object} deps
   * @param {{ get: Function }} deps.answerRepository
   * @param {{ isSuperAdmin: Function }} deps.userRepository
   * @param {{ get: Function, findByAnswersDocId: Function }} deps.studyRepository
   * @param {{ set: Function, update: Function, listByStudyAndType: Function }} deps.jobRepository
   * @param {{ enqueue: (data: object, options?: object) => Promise<void> }} deps.taskQueue
   * @param {{ serverTimestamp: Function }} deps.FieldValue
   * @param {() => number} [deps.now]
   */
  constructor({
    answerRepository,
    userRepository,
    studyRepository,
    jobRepository,
    taskQueue,
    FieldValue,
    now = () => Date.now(),
  }) {
    this.answerRepository = answerRepository
    this.userRepository = userRepository
    this.studyRepository = studyRepository
    this.jobRepository = jobRepository
    this.taskQueue = taskQueue
    this.FieldValue = FieldValue
    this.now = now
  }

  /**
   * @param {object} params
   * @param {string} params.uid
   * @param {object} params.input
   * @param {string} params.input.answersDocId
   * @param {string} [params.input.studyId]
   * @param {string} [params.input.userDocId]
   * @param {string} [params.input.locale]
   * @returns {Promise<{ status: 'queued'|'processing', jobId: string, jobDocId: string, reused: boolean }>}
   */
  async execute({ uid, input }) {
    const { answersDocId, studyId = null } = input || {}
    const userDocId = input?.userDocId || null
    const locale = resolveSummaryLocale(input?.locale)

    const { answer, study } = await resolveSummaryContext(
      {
        answerRepository: this.answerRepository,
        userRepository: this.userRepository,
        studyRepository: this.studyRepository,
      },
      { uid, answersDocId, studyId, userDocId },
    )

    if (collectSummaryPointers(answer, userDocId).length === 0) {
      fail('failed-precondition', 'There are no transcriptions to summarise')
    }

    const pending = await this.findPendingJob({
      studyId: study.id,
      answersDocId,
      userDocId,
      locale,
    })
    if (pending) {
      return {
        status: pending.status,
        jobId: pending.jobId,
        jobDocId: pending.id,
        reused: true,
      }
    }

    const queued = await enqueueTaskJob({
      repository: this.jobRepository,
      FieldValue: this.FieldValue,
      taskQueue: this.taskQueue,
      type: TRANSCRIPTION_SUMMARY_JOB_TYPE,
      data: {
        uid,
        studyId: study.id,
        answersDocId,
        userDocId,
        locale,
      },
      record: { summaryDocId: transcriptionSummaryDocId(userDocId) },
    })
    return { ...queued, reused: false }
  }

  /**
   * @param {object} params
   * @param {string} params.studyId
   * @param {string} params.answersDocId
   * @param {string|null} params.userDocId
   * @param {string} params.locale
   * @returns {Promise<object|null>}
   */
  async findPendingJob({ studyId, answersDocId, userDocId, locale }) {
    const jobs = await this.jobRepository.listByStudyAndType(
      studyId,
      TRANSCRIPTION_SUMMARY_JOB_TYPE,
    )
    const now = this.now()

    return (
      jobs.find(
        (job) =>
          (job.status === 'queued' || job.status === 'processing') &&
          job.answersDocId === answersDocId &&
          (job.userDocId || null) === userDocId &&
          job.locale === locale &&
          now - toMillis(job.updatedAt) < STALE_PENDING_JOB_MS,
      ) || null
    )
  }
}
