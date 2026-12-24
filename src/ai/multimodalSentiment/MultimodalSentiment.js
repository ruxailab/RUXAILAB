/**
 * Client model for a per-user/per-task Architecture B result.
 */
export default class MultimodalSentiment {
  constructor({
    id = null,
    answersDocId = null,
    userDocId = null,
    taskId = null,
    studyId = null,
    durationSeconds = 0,
    modalitiesPresent = {},
    counts = {},
    report = {},
    fusedTimeline = [],
    features = {},
    aggregates = {},
    createdAt = null,
    updatedAt = null,
  } = {}) {
    this.id = id
    this.answersDocId = answersDocId
    this.userDocId = userDocId
    this.taskId = taskId != null ? String(taskId) : null
    this.studyId = studyId
    this.durationSeconds = Number(durationSeconds) || 0
    this.modalitiesPresent =
      modalitiesPresent && typeof modalitiesPresent === 'object'
        ? { ...modalitiesPresent }
        : {}
    this.counts =
      counts && typeof counts === 'object' && !Array.isArray(counts)
        ? { ...counts }
        : {}
    this.report =
      report && typeof report === 'object' && !Array.isArray(report)
        ? { ...report }
        : {}
    this.fusedTimeline = Array.isArray(fusedTimeline)
      ? fusedTimeline.map((item) => ({ ...item }))
      : []
    this.features = {
      webcam: Array.isArray(features?.webcam) ? [...features.webcam] : [],
      audio: Array.isArray(features?.audio) ? [...features.audio] : [],
      screen: Array.isArray(features?.screen) ? [...features.screen] : [],
      mouse: Array.isArray(features?.mouse) ? [...features.mouse] : [],
    }
    this.aggregates =
      aggregates && typeof aggregates === 'object' ? { ...aggregates } : {}
    this.createdAt = createdAt
    this.updatedAt = updatedAt
  }

  static fromFirestore(data = {}, id = null) {
    return new MultimodalSentiment({
      id: id ?? data.id ?? null,
      answersDocId: data.answersDocId ?? null,
      userDocId: data.userDocId ?? null,
      taskId: data.taskId ?? null,
      studyId: data.studyId ?? null,
      durationSeconds: data.durationSeconds ?? 0,
      modalitiesPresent: data.modalitiesPresent ?? {},
      counts: data.counts ?? {},
      report: data.report ?? {},
      fusedTimeline: data.fusedTimeline ?? data.timeline ?? [],
      features: data.features ?? {},
      aggregates: data.aggregates ?? {},
      createdAt: data.createdAt ?? null,
      updatedAt: data.updatedAt ?? null,
    })
  }

  toJSON() {
    return {
      id: this.id,
      answersDocId: this.answersDocId,
      userDocId: this.userDocId,
      taskId: this.taskId,
      studyId: this.studyId,
      durationSeconds: this.durationSeconds,
      modalitiesPresent: this.modalitiesPresent,
      counts: this.counts,
      report: this.report,
      fusedTimeline: this.fusedTimeline,
      features: this.features,
      aggregates: this.aggregates,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    }
  }
}
