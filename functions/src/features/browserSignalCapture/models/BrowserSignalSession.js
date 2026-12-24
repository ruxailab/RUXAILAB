export const SESSION_STATUS = Object.freeze({
  PENDING: 'pending',
  CONSUMED: 'consumed',
  FAILED: 'failed',
})

export const TOKEN_PATTERN = /^[a-f0-9]{64}$/
export const CAPTURE_SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{8,160}$/
export const TOKEN_TTL_MS = 2 * 60 * 60 * 1000
export const MAX_NDJSON_BYTES = 20 * 1024 * 1024

/**
 * Short-lived mint for a browser-signal capture attempt.
 */
export class BrowserSignalSession {
  /**
   * @param {object} params
   * @param {string} params.id
   * @param {string} params.studyId
   * @param {string} params.tokenHash
   * @param {string} params.participantUid
   * @param {string} params.answerDocId
   * @param {number} params.taskIndex
   * @param {string} [params.taskId]
   * @param {string} params.status
   * @param {number} params.expiresAt
   * @param {number} params.createdAt
   * @param {number|null} [params.consumedAt]
   * @param {string|null} [params.storagePath]
   * @param {string|null} [params.downloadUrl]
   */
  constructor({
    id,
    studyId,
    tokenHash,
    participantUid,
    answerDocId,
    taskIndex,
    taskId = null,
    status,
    expiresAt,
    createdAt,
    consumedAt = null,
    storagePath = null,
    downloadUrl = null,
  }) {
    this.id = id
    this.studyId = studyId
    this.tokenHash = tokenHash
    this.participantUid = participantUid
    this.answerDocId = answerDocId
    this.taskIndex = taskIndex
    this.taskId = taskId
    this.status = status
    this.expiresAt = expiresAt
    this.createdAt = createdAt
    this.consumedAt = consumedAt
    this.storagePath = storagePath
    this.downloadUrl = downloadUrl
  }

  /**
   * @param {object} data
   * @param {string} id
   * @returns {BrowserSignalSession}
   */
  static fromFirestore(data, id) {
    return new BrowserSignalSession({
      id,
      studyId: data.studyId,
      tokenHash: data.tokenHash,
      participantUid: data.participantUid,
      answerDocId: data.answerDocId,
      taskIndex: data.taskIndex,
      taskId: data.taskId ?? null,
      status: data.status,
      expiresAt: data.expiresAt,
      createdAt: data.createdAt,
      consumedAt: data.consumedAt ?? null,
      storagePath: data.storagePath ?? null,
      downloadUrl: data.downloadUrl ?? null,
    })
  }

  /**
   * @returns {object}
   */
  toFirestore() {
    return {
      studyId: this.studyId,
      tokenHash: this.tokenHash,
      participantUid: this.participantUid,
      answerDocId: this.answerDocId,
      taskIndex: this.taskIndex,
      taskId: this.taskId,
      status: this.status,
      expiresAt: this.expiresAt,
      createdAt: this.createdAt,
      consumedAt: this.consumedAt,
      storagePath: this.storagePath,
      downloadUrl: this.downloadUrl,
    }
  }
}
