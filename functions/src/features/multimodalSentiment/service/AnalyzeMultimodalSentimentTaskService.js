import { fail } from '../../../core/errors.js'
import { ROLE, assertStudyAccess } from '../../../shared/auth/index.js'
import { MultimodalSentiment } from '../models/MultimodalSentiment.js'
import { processArchitectureB } from './processArchitectureB.js'

/**
 * Analyze Architecture B multimodal sentiment for a task and persist the result.
 */
export class AnalyzeMultimodalSentimentTaskService {
  /**
   * @param {object} deps
   * @param {import('../../../shared/repositories/FirestoreUserRepository.js').FirestoreUserRepository} deps.userRepository
   * @param {import('../../../shared/repositories/FirestoreAnswerRepository.js').FirestoreAnswerRepository} deps.answerRepository
   * @param {import('../../../shared/repositories/FirestoreStudyRepository.js').FirestoreStudyRepository} deps.studyRepository
   * @param {import('../repositories/FirestoreMultimodalSentimentRepository.js').FirestoreMultimodalSentimentRepository} deps.multimodalSentimentRepository
   * @param {object} deps.FieldValue
   * @param {string} deps.multimodalSentimentApiBaseUrl
   */
  constructor({
    userRepository,
    answerRepository,
    studyRepository,
    multimodalSentimentRepository,
    FieldValue,
    multimodalSentimentApiBaseUrl,
  }) {
    this.userRepository = userRepository
    this.answerRepository = answerRepository
    this.studyRepository = studyRepository
    this.multimodalSentimentRepository = multimodalSentimentRepository
    this.FieldValue = FieldValue
    this.multimodalSentimentApiBaseUrl = multimodalSentimentApiBaseUrl
  }

  /**
   * Authorize the caller and confirm the task has webcam and audio for Architecture B.
   *
   * @param {object} params
   * @param {string} params.uid
   * @param {object} params.input
   * @returns {Promise<{
   *   answersDocId: string,
   *   userDocId: string,
   *   taskId: string,
   *   studyId: string|null,
   *   baseUrl: string,
   *   task: object,
   * }>}
   */
  async resolveContext({ uid, input }) {
    const {
      answersDocId,
      userDocId,
      taskId,
      studyId = null,
    } = input || {}

    const baseUrl = (this.multimodalSentimentApiBaseUrl || '').replace(/\/$/, '')
    if (!baseUrl) {
      fail(
        'failed-precondition',
        'MULTIMODAL_SENTIMENT_API_BASE_URL is not configured',
      )
    }

    const [answerData, isSuperAdmin] = await Promise.all([
      this.answerRepository.get(answersDocId),
      this.userRepository.isSuperAdmin(uid),
    ])

    if (!answerData) {
      fail('not-found', 'Answer document not found')
    }

    const resolvedStudyId = studyId || answerData.studyId || null
    const study = resolvedStudyId
      ? await this.studyRepository.get(resolvedStudyId)
      : await this.studyRepository.findByAnswersDocId(answersDocId)

    if (!study) {
      fail(
        'not-found',
        resolvedStudyId ? 'Study not found' : 'Study not found for answersDocId',
      )
    }
    if (studyId && study.answersDocId && study.answersDocId !== answersDocId) {
      fail('invalid-argument', 'studyId does not match answersDocId')
    }

    assertStudyAccess(study, uid, isSuperAdmin, {
      allowedRoles: [ROLE.ADMIN, ROLE.MANAGER],
      message: 'Multimodal sentiment analysis is not permitted',
    })

    const effectiveStudyId = resolvedStudyId || study.id || null
    if (!effectiveStudyId) {
      fail('failed-precondition', 'Study id is required for multimodal sentiment')
    }

    const normalizedTaskId = String(taskId)
    const task =
      answerData.taskAnswers?.[userDocId]?.tasks?.[normalizedTaskId] ?? null
    if (!task) {
      fail('not-found', 'Task not found for the given userDocId/taskId')
    }

    if (!hasTaskMedia(task)) {
      fail(
        'failed-precondition',
        'Webcam and audio recordings are required for this task',
      )
    }

    return {
      answersDocId,
      userDocId,
      taskId: normalizedTaskId,
      studyId: effectiveStudyId,
      baseUrl,
      task,
    }
  }

  /**
   * @param {object} params
   * @param {string} params.uid
   * @param {object} params.input
   * @returns {Promise<object>}
   */
  async execute({ uid, input }) {
    const {
      answersDocId,
      userDocId,
      taskId: normalizedTaskId,
      studyId,
      baseUrl,
      task,
    } = await this.resolveContext({ uid, input })

    const mapped = await processArchitectureB({
      baseUrl,
      studyId,
      answersDocId,
      userDocId,
      taskId: normalizedTaskId,
    })

    const now = this.FieldValue.serverTimestamp()
    const existingDocId = task.multimodalSentimentDocId || null
    let existing = null
    if (existingDocId) {
      existing = await this.multimodalSentimentRepository.get(existingDocId)
    }

    const documentId =
      existing?.id ||
      MultimodalSentiment.documentId(answersDocId, userDocId, normalizedTaskId)

    const draft = MultimodalSentiment.create({
      id: documentId,
      answersDocId,
      userDocId,
      taskId: normalizedTaskId,
      studyId: mapped.studyId || studyId,
      durationSeconds: mapped.durationSeconds,
      modalitiesPresent: mapped.modalitiesPresent,
      counts: mapped.counts,
      report: mapped.report,
      fusedTimeline: mapped.fusedTimeline,
      features: mapped.features,
      aggregates: mapped.aggregates,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    })

    await this.multimodalSentimentRepository.set(documentId, draft, {
      merge: false,
    })

    if (!existing) {
      await this.answerRepository.setMultimodalSentimentDocId(
        answersDocId,
        userDocId,
        normalizedTaskId,
        documentId,
      )
    }

    const saved = draft.withId(documentId)
    return {
      answersDocId,
      userDocId,
      taskId: normalizedTaskId,
      multimodalSentimentDocId: saved.id,
      durationSeconds: saved.durationSeconds,
      modalitiesPresent: saved.modalitiesPresent,
      counts: saved.counts,
      aggregates: saved.aggregates,
      result: saved.toJSON(),
    }
  }
}

function mediaUrl(value) {
  if (typeof value === 'string' && value.trim()) return value
  if (value && typeof value === 'object') {
    const nested = value.url || value.downloadURL || value.downloadUrl
    if (typeof nested === 'string' && nested.trim()) return nested
  }
  return ''
}

function hasTaskMedia(task) {
  const hasWebcam = Boolean(
    mediaUrl(task?.webcamRecordURL) || mediaUrl(task?.videoRecordURL),
  )
  const hasAudio = Boolean(
    mediaUrl(task?.audioRecordURL) || mediaUrl(task?.moderatorAudioURL),
  )
  return hasWebcam && hasAudio
}
