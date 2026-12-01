import { fail } from '../../../core/errors.js'
import { ROLE, resolveStudyRole } from '../../../shared/auth/studyAccess.js'

/**
 * Unmoderated USER studies only. Allows assigned USER/ADMIN/MANAGER roles,
 * public studies, and anonymous participants with a USER role mapping.
 *
 * @param {object|null|undefined} study
 * @param {string} uid
 */
export function assertUnmoderatedBrowserSignalParticipant(study, uid) {
  if (!study) fail('not-found', 'Study not found')

  const studyType = String(study.testType || '').toUpperCase()
  if (studyType !== 'USER' || study.subType === 'USER_MODERATED') {
    fail(
      'failed-precondition',
      'Browser signal capture is only available for unmoderated user tests',
    )
  }

  const role = resolveStudyRole(study, uid)
  const canAnswer =
    role === ROLE.USER || role === ROLE.ADMIN || role === ROLE.MANAGER
  if (canAnswer || study.isPublic === true) return

  fail(
    'permission-denied',
    'This account cannot mint a browser signal capture token for this study',
  )
}

/**
 * @param {object} study
 * @param {object|null|undefined} answer
 * @param {string} answerId
 */
export function assertAnswerLinked(study, answer, answerId) {
  if (!answer) fail('not-found', 'Answer document not found')
  if (!study.answersDocId || study.answersDocId !== answerId) {
    fail('failed-precondition', 'Answer document is not linked to this study')
  }
}

/**
 * @param {object} study
 * @param {number} taskIndex
 * @returns {object}
 */
export function resolveStudyTask(study, taskIndex) {
  if (!Number.isInteger(taskIndex) || taskIndex < 0) {
    fail('invalid-argument', 'taskIndex must be a non-negative integer')
  }
  const tasks = study?.testStructure?.userTasks
  if (!Array.isArray(tasks) || taskIndex >= tasks.length) {
    fail('not-found', 'Task not found')
  }
  const task = tasks[taskIndex]
  if (!task?.hasMouseTracking) {
    fail(
      'failed-precondition',
      'Mouse tracking is not enabled for this task',
    )
  }
  return task
}
