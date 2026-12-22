import { fail } from '../../../core/errors.js'
import { ROLE, assertStudyAccess } from '../../../shared/auth/index.js'

// Everyone who can open the participant analytics dialog can also see the
// browser-tracking download link, so reading the parsed signals must use the
// same access surface (study member or super-admin), not only researchers.
const READER_ROLES = [
  ROLE.ADMIN,
  ROLE.MANAGER,
  ROLE.USER,
  ROLE.OBSERVATOR,
]
import { parseBrowserSignals } from '../models/parseBrowserSignals.js'

/**
 * Researcher-facing read of captured mouse signals for one participant task.
 *
 * Locates the NDJSON artifact through consumed capture sessions (trusted
 * storage paths) and returns normalized events, KPIs, a per-second timeline
 * and heatmap points. Never returns raw personal data or Storage tokens.
 */
export class GetBrowserSignalsService {
  /**
   * @param {object} deps
   * @param {import('../../../shared/repositories/FirestoreUserRepository.js').FirestoreUserRepository} deps.userRepository
   * @param {import('../../../shared/repositories/FirestoreAnswerRepository.js').FirestoreAnswerRepository} deps.answerRepository
   * @param {import('../../../shared/repositories/FirestoreStudyRepository.js').FirestoreStudyRepository} deps.studyRepository
   * @param {import('../repositories/FirestoreBrowserSignalSessionRepository.js').FirestoreBrowserSignalSessionRepository} deps.sessionRepository
   * @param {import('../repositories/BrowserSignalStorageRepository.js').BrowserSignalStorageRepository} deps.storageRepository
   */
  constructor({
    userRepository,
    answerRepository,
    studyRepository,
    sessionRepository,
    storageRepository,
  }) {
    this.userRepository = userRepository
    this.answerRepository = answerRepository
    this.studyRepository = studyRepository
    this.sessionRepository = sessionRepository
    this.storageRepository = storageRepository
  }

  /**
   * @param {object} params
   * @param {string} params.uid
   * @param {object} params.input
   * @param {string} params.input.answersDocId
   * @param {string} params.input.userDocId
   * @param {number} params.input.taskIndex
   * @param {string} [params.input.studyId]
   * @returns {Promise<{
   *   taskIndex: number,
   *   storagePath: string|null,
   *   summary: object,
   *   events: object[],
   *   timeline: object[],
   *   heatmap: object[],
   * }>}
   */
  async execute({ uid, input }) {
    const { answersDocId, userDocId, taskIndex, studyId = null } = input || {}

    if (!Number.isInteger(taskIndex) || taskIndex < 0) {
      fail('invalid-argument', 'taskIndex must be a non-negative integer')
    }

    const answerData = await this.answerRepository.get(answersDocId)
    if (!answerData) fail('not-found', 'Answer document not found')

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

    const isSuperAdmin = await this.userRepository.isSuperAdmin(uid)
    assertStudyAccess(study, uid, isSuperAdmin, {
      allowedRoles: READER_ROLES,
      message: 'Browser signal read is not permitted',
    })

    const studyKey = study.id || resolvedStudyId
    const sessions = await this.sessionRepository.listByParticipant(
      studyKey,
      userDocId,
      answersDocId,
    )
    const session = sessions
      .filter((item) => Number(item.taskIndex) === taskIndex)
      .sort((a, b) => (b.consumedAt || 0) - (a.consumedAt || 0))
      .find((item) => typeof item.storagePath === 'string' && item.storagePath)

    if (!session) {
      fail('not-found', 'No browser signal capture found for this task')
    }

    const ndjson = await this.storageRepository.readText(session.storagePath)
    if (!ndjson.trim()) {
      fail('not-found', 'Browser signal capture is empty')
    }

    const parsed = parseBrowserSignals(ndjson)
    return {
      taskIndex,
      storagePath: session.storagePath,
      ...parsed,
    }
  }
}
