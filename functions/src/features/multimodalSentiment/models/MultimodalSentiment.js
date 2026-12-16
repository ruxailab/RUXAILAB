/**
 * Domain model for a per-user/per-task Architecture B (multimodal) result.
 */
export class MultimodalSentiment {
  /**
   * @param {object} params
   */
  constructor({
    id = null,
    answersDocId,
    userDocId,
    taskId,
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
  }) {
    this.id = id
    this.answersDocId = answersDocId
    this.userDocId = userDocId
    this.taskId = String(taskId)
    this.studyId = studyId ?? null
    this.durationSeconds = Number(durationSeconds) || 0
    this.modalitiesPresent = cloneObject(modalitiesPresent)
    this.counts = cloneObject(counts)
    this.report = cloneObject(report)
    this.fusedTimeline = Array.isArray(fusedTimeline)
      ? fusedTimeline.map((item) => cloneValue(item))
      : []
    this.features = {
      webcam: asList(features?.webcam),
      audio: asList(features?.audio),
      screen: asList(features?.screen),
      mouse: asList(features?.mouse),
    }
    this.aggregates = cloneObject(aggregates)
    this.createdAt = createdAt
    this.updatedAt = updatedAt
  }

  /**
   * @param {object} params
   * @returns {MultimodalSentiment}
   */
  static create(params) {
    return new MultimodalSentiment(params)
  }

  /**
   * @param {string} answersDocId
   * @param {string} userDocId
   * @param {string|number} taskId
   * @returns {string}
   */
  static documentId(answersDocId, userDocId, taskId) {
    return [answersDocId, userDocId, String(taskId)]
      .join('__')
      .replaceAll('/', '_')
  }

  /**
   * @param {object} data
   * @param {string|null} [id]
   * @returns {MultimodalSentiment}
   */
  static fromFirestore(data = {}, id = null) {
    return MultimodalSentiment.create({
      id: id ?? data.id ?? null,
      answersDocId: data.answersDocId,
      userDocId: data.userDocId,
      taskId: data.taskId,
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

  /**
   * @param {string} id
   * @returns {MultimodalSentiment}
   */
  withId(id) {
    return MultimodalSentiment.create({
      ...this.toJSON(),
      id,
    })
  }

  /**
   * @returns {object}
   */
  toFirestore() {
    return {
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

  /**
   * @returns {object}
   */
  toJSON() {
    return {
      id: this.id,
      ...this.toFirestore(),
    }
  }
}

function asList(value) {
  return Array.isArray(value) ? value.map((item) => cloneValue(item)) : []
}

function cloneObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return { ...value }
}

function cloneValue(value) {
  if (value == null || typeof value !== 'object') return value
  return Array.isArray(value) ? value.map(cloneValue) : { ...value }
}
