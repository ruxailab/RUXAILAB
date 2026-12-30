import { fail } from '../../../core/errors.js'
import {
  ROLE,
  hasStudyRole,
  normalizeStudyType,
} from '../../../shared/auth/index.js'
import { SUMMARY_ERROR_REASON } from './summaryErrorReasons.js'

/**
 * Load and authorise the study behind a summary request.
 *
 * @param {object} deps
 * @param {{ get: Function }} deps.answerRepository
 * @param {{ isSuperAdmin: Function }} deps.userRepository
 * @param {{ get: Function, findByAnswersDocId: Function }} deps.studyRepository
 * @param {object} params
 * @param {string} params.uid
 * @param {string} params.answersDocId
 * @param {string|null} [params.studyId]
 * @param {string|null} [params.userDocId]
 * @returns {Promise<{ answer: object, study: object }>}
 */
export async function resolveSummaryContext(
  { answerRepository, userRepository, studyRepository },
  { uid, answersDocId, studyId = null, userDocId = null },
) {
  // userDocId becomes part of a document id.
  if (userDocId && String(userDocId).includes('/')) {
    fail('invalid-argument', 'userDocId is invalid')
  }

  const [answer, isSuperAdmin] = await Promise.all([
    answerRepository.get(answersDocId),
    userRepository.isSuperAdmin(uid),
  ])
  if (!answer) fail('not-found', 'Answer document not found')

  const resolvedStudyId = studyId || answer.studyId || null
  const study = resolvedStudyId
    ? await studyRepository.get(resolvedStudyId)
    : await studyRepository.findByAnswersDocId(answersDocId)
  if (!study) fail('not-found', 'Study not found')
  // Access is checked on the study, so the answers must belong to it.
  const answersMatch = study.answersDocId
    ? study.answersDocId === answersDocId
    : String(answer.studyId || '') === String(study.id || '')
  const studyMatches =
    !answer.studyId || !study.id || String(answer.studyId) === String(study.id)
  if (!answersMatch || !studyMatches) {
    fail('invalid-argument', 'studyId does not match answersDocId')
  }

  if (!hasStudyRole(study, uid, isSuperAdmin, [ROLE.ADMIN, ROLE.MANAGER])) {
    fail('permission-denied', 'Transcription summary is not permitted', {
      reason: SUMMARY_ERROR_REASON.PERMISSION_DENIED,
    })
  }

  if (normalizeStudyType(study.testType) !== 'USER') {
    fail(
      'failed-precondition',
      'Transcription summaries are only available for user studies',
      { reason: SUMMARY_ERROR_REASON.INCOMPATIBLE_STUDY },
    )
  }

  if (userDocId) {
    const participant = answer.taskAnswers?.[userDocId]
    if (!participant || participant.hidden === true) {
      fail('not-found', 'Participant not found')
    }
  }

  return { answer, study }
}
