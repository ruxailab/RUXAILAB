import { fail } from '../../../core/errors.js'
import { ROLE, assertStudyAccess } from '../../../shared/auth/index.js'

/**
 * Delete a multimodal sentiment document and clear the task pointer.
 */
export class DeleteMultimodalSentimentService {
  /**
   * @param {object} deps
   * @param {import('../../../shared/repositories/FirestoreUserRepository.js').FirestoreUserRepository} deps.userRepository
   * @param {import('../../../shared/repositories/FirestoreAnswerRepository.js').FirestoreAnswerRepository} deps.answerRepository
   * @param {import('../../../shared/repositories/FirestoreStudyRepository.js').FirestoreStudyRepository} deps.studyRepository
   * @param {import('../repositories/FirestoreMultimodalSentimentRepository.js').FirestoreMultimodalSentimentRepository} deps.multimodalSentimentRepository
   */
  constructor({
    userRepository,
    answerRepository,
    studyRepository,
    multimodalSentimentRepository,
  }) {
    this.userRepository = userRepository
    this.answerRepository = answerRepository
    this.studyRepository = studyRepository
    this.multimodalSentimentRepository = multimodalSentimentRepository
  }

  /**
   * @param {object} params
   * @param {string} params.uid
   * @param {object} params.input
   * @param {string} params.input.multimodalSentimentDocId
   * @param {string} [params.input.studyId]
   * @returns {Promise<{
   *   id: string,
   *   answersDocId: string,
   *   userDocId: string,
   *   taskId: string,
   *   multimodalSentimentDocId: string|null,
   * }>}
   */
  async execute({ uid, input }) {
    const { multimodalSentimentDocId, studyId = null } = input || {}

    const document = await this.multimodalSentimentRepository.get(
      multimodalSentimentDocId,
    )
    if (!document) {
      fail('not-found', 'Multimodal sentiment document not found')
    }

    const { answersDocId, userDocId, taskId } = document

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
      message: 'Multimodal sentiment delete is not permitted',
    })

    const currentPointer =
      answerData.taskAnswers?.[userDocId]?.tasks?.[String(taskId)]
        ?.multimodalSentimentDocId ?? null
    const wasPointer =
      String(currentPointer || '') === String(multimodalSentimentDocId)

    await this.multimodalSentimentRepository.delete(multimodalSentimentDocId)

    if (wasPointer) {
      await this.answerRepository.setMultimodalSentimentDocId(
        answersDocId,
        userDocId,
        String(taskId),
        null,
      )
    }

    return {
      id: multimodalSentimentDocId,
      answersDocId,
      userDocId,
      taskId: String(taskId),
      multimodalSentimentDocId: wasPointer ? null : currentPointer || null,
    }
  }
}
