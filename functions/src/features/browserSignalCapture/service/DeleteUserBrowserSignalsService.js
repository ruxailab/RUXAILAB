import { fail } from '../../../core/errors.js'
import { ROLE, assertStudyAccess } from '../../../shared/auth/index.js'

/**
 * Delete browser-signal sessions and NDJSON artifacts for one participant
 * report (answersDocId + userDocId).
 */
export class DeleteUserBrowserSignalsService {
  /**
   * @param {object} deps
   * @param {import('../../../shared/repositories/FirestoreUserRepository.js').FirestoreUserRepository} deps.userRepository
   * @param {import('../../../shared/repositories/FirestoreAnswerRepository.js').FirestoreAnswerRepository} deps.answerRepository
   * @param {import('../../../shared/repositories/FirestoreStudyRepository.js').FirestoreStudyRepository} deps.studyRepository
   * @param {import('../repositories/FirestoreBrowserSignalSessionRepository.js').FirestoreBrowserSignalSessionRepository} deps.sessionRepository
   * @param {{ bucket: Function }} deps.storage
   */
  constructor({
    userRepository,
    answerRepository,
    studyRepository,
    sessionRepository,
    storage,
  }) {
    this.userRepository = userRepository
    this.answerRepository = answerRepository
    this.studyRepository = studyRepository
    this.sessionRepository = sessionRepository
    this.storage = storage
  }

  /**
   * @param {object} params
   * @param {string} params.uid
   * @param {object} params.input
   * @param {string} params.input.answersDocId
   * @param {string} params.input.userDocId
   * @param {string} [params.input.studyId]
   * @returns {Promise<{
   *   deletedSessionCount: number,
   *   deletedFileCount: number,
   *   answersDocId: string,
   *   userDocId: string,
   * }>}
   */
  async execute({ uid, input }) {
    const { answersDocId, userDocId, studyId = null } = input || {}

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
      message: 'Browser signal delete is not permitted',
    })

    const studyKey = study.id || resolvedStudyId
    const sessions = await this.sessionRepository.listByParticipant(
      studyKey,
      userDocId,
      answersDocId,
    )

    const deletedFileCount = await this.deleteTrackingFiles({
      studyId: studyKey,
      userDocId,
      sessions,
    })

    const deletedSessionCount = await this.sessionRepository.deleteMany(
      studyKey,
      sessions.map((session) => session.id),
    )

    return {
      deletedSessionCount,
      deletedFileCount,
      answersDocId,
      userDocId,
    }
  }

  /**
   * Remove known session paths plus any leftover NDJSON under the participant
   * browser_tracking folders.
   *
   * @param {object} params
   * @param {string} params.studyId
   * @param {string} params.userDocId
   * @param {import('../models/BrowserSignalSession.js').BrowserSignalSession[]} params.sessions
   * @returns {Promise<number>}
   */
  async deleteTrackingFiles({ studyId, userDocId, sessions }) {
    if (!this.storage) return 0

    const bucket = this.storage.bucket()
    const paths = new Set(
      sessions
        .map((session) => session.storagePath)
        .filter((path) => typeof path === 'string' && path.length > 0),
    )

    const prefix = `tests/${studyId}/${userDocId}/`
    try {
      const [files] = await bucket.getFiles({ prefix })
      for (const file of files || []) {
        if (String(file.name || '').includes('/browser_tracking/')) {
          paths.add(file.name)
        }
      }
    } catch {
      // Fall through and still try explicit session paths.
    }

    if (!paths.size) return 0

    const results = await Promise.all(
      [...paths].map(async (path) => {
        try {
          await bucket.file(path).delete({ ignoreNotFound: true })
          return 1
        } catch {
          return 0
        }
      }),
    )

    return results.reduce((sum, value) => sum + value, 0)
  }
}
