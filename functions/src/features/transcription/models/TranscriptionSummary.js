/**
 * AI summary of think-aloud transcriptions, for a whole study or one participant.
 *
 * Stored at:
 * - answers/{answersDocId}/analytics/transcriptionSummary (study)
 * - answers/{answersDocId}/analytics/transcriptionSummary__{userDocId} (participant)
 */
export class TranscriptionSummary {
  /**
   * @param {object} params
   * @param {'study'|'participant'} params.scope
   * @param {string|null} [params.userDocId]
   * @param {string} params.overview
   * @param {Array<{
   *   category: string,
   *   title: string,
   *   detail: string,
   *   evidence: Array<{ userDocId: string, taskId: string, quote: string, time: number|null }>,
   * }>} params.findings
   * @param {string} params.limitations
   * @param {'direct'|'chunked'|'map-reduce'} params.strategy
   * @param {string} params.model
   * @param {string} params.locale
   * @param {number} params.promptVersion
   * @param {string} params.fingerprint
   * @param {string[]} params.transcriptionIds
   * @param {number} params.participantCount
   * @param {number} [params.droppedEvidence]
   * @param {unknown} [params.generatedAt]
   */
  constructor({
    scope,
    userDocId = null,
    overview = '',
    findings = [],
    limitations = '',
    strategy,
    model,
    locale,
    promptVersion,
    fingerprint,
    transcriptionIds = [],
    participantCount = 0,
    droppedEvidence = 0,
    generatedAt = null,
  }) {
    this.scope = scope
    this.userDocId = userDocId
    this.overview = overview
    this.findings = findings
    this.limitations = limitations
    this.strategy = strategy
    this.model = model
    this.locale = locale
    this.promptVersion = promptVersion
    this.fingerprint = fingerprint
    this.transcriptionIds = transcriptionIds
    this.participantCount = participantCount
    this.droppedEvidence = droppedEvidence
    this.generatedAt = generatedAt
  }

  /**
   * @param {object} data
   * @returns {TranscriptionSummary}
   */
  static fromFirestore(data = {}) {
    return new TranscriptionSummary({
      scope: data.scope === 'participant' ? 'participant' : 'study',
      userDocId: data.userDocId ?? null,
      overview: data.overview ?? '',
      findings: Array.isArray(data.findings) ? data.findings : [],
      limitations: data.limitations ?? '',
      strategy: data.strategy ?? 'direct',
      model: data.model ?? '',
      locale: data.locale ?? 'en',
      promptVersion: Number(data.promptVersion) || 0,
      fingerprint: data.fingerprint ?? '',
      transcriptionIds: Array.isArray(data.transcriptionIds)
        ? data.transcriptionIds
        : [],
      participantCount: Number(data.participantCount) || 0,
      droppedEvidence: Number(data.droppedEvidence) || 0,
      generatedAt: data.generatedAt ?? null,
    })
  }

  /**
   * @returns {object}
   */
  toFirestore() {
    return {
      scope: this.scope,
      userDocId: this.userDocId,
      overview: this.overview,
      findings: this.findings,
      limitations: this.limitations,
      strategy: this.strategy,
      model: this.model,
      locale: this.locale,
      promptVersion: this.promptVersion,
      fingerprint: this.fingerprint,
      transcriptionIds: this.transcriptionIds,
      participantCount: this.participantCount,
      droppedEvidence: this.droppedEvidence,
      generatedAt: this.generatedAt,
    }
  }
}
