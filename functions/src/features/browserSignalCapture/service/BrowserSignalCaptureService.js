import { randomUUID } from 'crypto'
import { fail } from '../../../core/errors.js'
import {
  assertAnswerLinked,
  assertUnmoderatedBrowserSignalParticipant,
  resolveStudyTask,
} from './access.js'
import { summarizeNdjson } from '../models/summarizeNdjson.js'
import {
  BrowserSignalSession,
  CAPTURE_SESSION_ID_PATTERN,
  MAX_NDJSON_BYTES,
  SESSION_STATUS,
  TOKEN_PATTERN,
  TOKEN_TTL_MS,
} from '../models/BrowserSignalSession.js'
import { writeCaptureLogEvent } from './writeCaptureLogEvent.js'

/**
 * Mints short-lived capture tokens and ingests NDJSON from the capture host.
 */
export class BrowserSignalCaptureService {
  /**
   * @param {object} deps
   * @param {object} deps.sessionRepository
   * @param {{ get: Function }} deps.studyRepository
   * @param {{ get: Function, update: Function }} deps.answerRepository
   * @param {FirebaseFirestore.Firestore} deps.db
   * @param {{ serverTimestamp: Function }} deps.FieldValue
   * @param {{ bucket: Function }} deps.storage
   * @param {() => number} deps.now
   * @param {() => string} deps.createToken
   * @param {() => string} deps.createCaptureSessionId
   * @param {() => string} deps.resolveIngestUrl
   * @param {(token: string) => string} deps.hashToken
   */
  constructor({
    sessionRepository,
    studyRepository,
    answerRepository,
    db,
    FieldValue,
    storage,
    now,
    createToken,
    createCaptureSessionId,
    resolveIngestUrl,
    hashToken,
  }) {
    this.sessionRepository = sessionRepository
    this.studyRepository = studyRepository
    this.answerRepository = answerRepository
    this.db = db
    this.FieldValue = FieldValue
    this.storage = storage
    this.now = now
    this.createToken = createToken
    this.createCaptureSessionId = createCaptureSessionId
    this.resolveIngestUrl = resolveIngestUrl
    this.hashToken = hashToken
  }

  /**
   * @param {object} params
   * @param {string} params.uid
   * @param {{ studyId: string, answerId: string, taskIndex: number, taskId?: string|number }} params.input
   */
  async mint({ uid, input }) {
    if (!uid) fail('unauthenticated', 'Authentication required')

    const studyId = String(input.studyId || '')
    const answerId = String(input.answerId || '')
    const taskIndex = input.taskIndex
    if (!studyId || !answerId) {
      fail('invalid-argument', 'studyId and answerId are required')
    }
    if (!Number.isInteger(taskIndex) || taskIndex < 0) {
      fail('invalid-argument', 'taskIndex must be a non-negative integer')
    }

    const study = await this.studyRepository.get(studyId)
    assertUnmoderatedBrowserSignalParticipant(study, uid)

    const answer = await this.answerRepository.get(answerId)
    assertAnswerLinked(study, answer, answerId)

    const participantAnswer = answer?.taskAnswers?.[uid]
    if (participantAnswer?.submitted === true) {
      fail('failed-precondition', 'Answer is already submitted')
    }

    const task = resolveStudyTask(study, taskIndex)
    const token = this.createToken()
    if (!TOKEN_PATTERN.test(token)) {
      fail('internal', 'Failed to mint capture token')
    }

    const captureSessionId = this.createCaptureSessionId()
    if (!CAPTURE_SESSION_ID_PATTERN.test(captureSessionId)) {
      fail('internal', 'Failed to mint capture session id')
    }

    const createdAt = this.now()
    const expiresAt = createdAt + TOKEN_TTL_MS
    const session = new BrowserSignalSession({
      id: captureSessionId,
      studyId,
      tokenHash: this.hashToken(token),
      participantUid: uid,
      answerDocId: answerId,
      taskIndex,
      taskId: task?.id != null ? String(task.id) : input.taskId != null
        ? String(input.taskId)
        : null,
      status: SESSION_STATUS.PENDING,
      expiresAt,
      createdAt,
    })

    await this.sessionRepository.set(studyId, captureSessionId, session)

    return {
      token,
      captureSessionId,
      expiresAt,
      ingestUrl: this.resolveIngestUrl(),
    }
  }

  /**
   * @param {object} params
   * @param {string} params.token
   * @param {string|null} params.ndjson
   * @param {'completed'|'failed'} params.outcome
   * @param {number|null} [params.eventCount]
   * @param {string|null} [params.reason]
   * @param {string|null} [params.captureSessionId]
   * @param {string|null} [params.studyId]
   */
  async ingest({
    token,
    ndjson,
    outcome,
    eventCount = null,
    reason = null,
    captureSessionId = null,
    studyId = null,
  }) {
    if (!TOKEN_PATTERN.test(String(token || ''))) {
      fail('unauthenticated', 'Invalid capture token')
    }

    const tokenHash = this.hashToken(token)
    let session = null

    if (studyId && captureSessionId) {
      session = await this.sessionRepository.get(studyId, captureSessionId)
      if (session && session.tokenHash !== tokenHash) {
        fail('permission-denied', 'Capture token mismatch')
      }
    }

    if (!session) {
      if (!studyId) {
        fail('invalid-argument', 'studyId is required for ingest')
      }
      session = await this.sessionRepository.findByTokenHash(
        studyId,
        tokenHash,
      )
    }

    if (!session) fail('not-found', 'Capture session not found')
    if (session.status !== SESSION_STATUS.PENDING) {
      fail('failed-precondition', 'Capture session already consumed')
    }
    if (session.expiresAt < this.now()) {
      fail('failed-precondition', 'Capture token expired')
    }

    const study = await this.studyRepository.get(session.studyId)
    if (!study) fail('not-found', 'Study not found')

    const taskRef = `task:${session.taskIndex}`

    if (outcome === 'failed') {
      await this.sessionRepository.update(session.studyId, session.id, {
        status: SESSION_STATUS.FAILED,
        consumedAt: this.now(),
      })
      await writeCaptureLogEvent({
        db: this.db,
        FieldValue: this.FieldValue,
        study,
        studyId: session.studyId,
        uid: session.participantUid,
        requestId: `failed:${session.id}`,
        details: {
          taskRef,
          outcome: 'failed',
          ...(Number.isFinite(eventCount) ? { eventCount } : {}),
          ...(reason ? {} : {}),
        },
      })
      return { status: 'failed', captureSessionId: session.id }
    }

    const body = String(ndjson || '')
    const byteSize = Buffer.byteLength(body, 'utf8')
    if (byteSize <= 0) fail('invalid-argument', 'Empty signal payload')
    if (byteSize > MAX_NDJSON_BYTES) {
      fail('invalid-argument', 'Signal payload exceeds size limit')
    }

    const summary = summarizeNdjson(body)
    const storagePath = [
      'tests',
      session.studyId,
      session.participantUid,
      `task_${session.taskIndex}`,
      'browser_tracking',
      `${session.id}.ndjson`,
    ].join('/')

    const downloadToken = randomUUID()
    const bucket = this.storage.bucket()
    await bucket.file(storagePath).save(Buffer.from(body, 'utf8'), {
      resumable: false,
      metadata: {
        contentType: 'application/x-ndjson',
        metadata: { firebaseStorageDownloadTokens: downloadToken },
      },
    })

    const downloadUrl =
      `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/` +
      `${encodeURIComponent(storagePath)}?alt=media&token=${downloadToken}`

    const taskKey = String(session.taskIndex)
    const prefix = `taskAnswers.${session.participantUid}.tasks.${taskKey}`
    await this.answerRepository.update(session.answerDocId, {
      [`${prefix}.browserTrackingURL`]: downloadUrl,
      [`${prefix}.browserTrackingSize`]: byteSize,
      [`${prefix}.browserTrackingSummary`]: summary,
    })

    await this.sessionRepository.update(session.studyId, session.id, {
      status: SESSION_STATUS.CONSUMED,
      consumedAt: this.now(),
      storagePath,
      downloadUrl,
    })

    await writeCaptureLogEvent({
      db: this.db,
      FieldValue: this.FieldValue,
      study,
      studyId: session.studyId,
      uid: session.participantUid,
      requestId: `completed:${session.id}`,
      details: {
        taskRef,
        outcome: 'completed',
        eventCount: summary.eventCount,
        byteSize,
      },
    })

    return {
      status: 'completed',
      captureSessionId: session.id,
      downloadUrl,
      summary,
    }
  }
}
