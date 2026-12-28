import TaskAnswer from './TaskAnswer'

export default class UserStudyEvaluatorAnswer {
  constructor({
    preTestAnswer,
    consent,
    postTestAnswer,
    preTestCompleted,
    consentCompleted,
    fullName,
    postTestCompleted,
    tasks,
    progress,
    total,
    totalTestTimeMs,
    submitted,
    userDocId,
    lastUpdate,
    invited,
    hidden,
    sessionNotes,
  } = {}) {
    this.preTestAnswer = preTestAnswer ?? []
    this.consent = consent ?? ''
    this.postTestAnswer = postTestAnswer ?? []
    this.preTestCompleted = preTestCompleted ?? false
    this.consentCompleted = consentCompleted ?? false
    this.fullName = fullName ?? ''
    this.postTestCompleted = postTestCompleted ?? false
    this.tasks = tasks ?? {}
    this.progress = progress ?? null
    this.total = total ?? 0
    this.totalTestTimeMs = totalTestTimeMs ?? 0
    this.submitted = submitted ?? false
    this.userDocId = userDocId ?? null
    this.lastUpdate = lastUpdate ?? null
    this.invited = invited ?? false
    this.hidden = hidden ?? false
    this.sessionNotes = sessionNotes ?? [] // [{ text, timestamp, taskIndex, authorId }]
  }
  static toModel(data) {
    return new UserStudyEvaluatorAnswer({
      ...data,
      tasks: Object.fromEntries(
        Object.entries(data.tasks).map(([key, value]) => [
          key,
          TaskAnswer.toModel(value),
        ]),
      ),
    })
  }

  /**
   * Prefer current task payloads, but keep browser-tracking artifacts that only
   * exist on the server copy (written by ingestBrowserSignals).
   *
   * @param {object} savedTasks
   * @param {object} currentTasks
   * @returns {object}
   */
  static mergeTasksPreservingBrowserTracking(
    savedTasks = {},
    currentTasks = {},
  ) {
    const saved = savedTasks || {}
    const current = currentTasks || {}
    const keys = new Set([...Object.keys(saved), ...Object.keys(current)])
    const tasks = {}
    for (const key of keys) {
      if (current[key] == null) {
        tasks[key] = saved[key]
        continue
      }
      tasks[key] = TaskAnswer.withPreservedAdminCompletionOverride(
        TaskAnswer.withPreservedBrowserTracking(current[key], saved[key]),
        saved[key],
      )
    }
    return tasks
  }

  static mergeProgress(saved = {}, current = {}) {
    return UserStudyEvaluatorAnswer.toModel({
      ...saved,
      consent: current.consent,
      consentCompleted: current.consentCompleted,
      preTestCompleted: current.preTestCompleted,
      preTestAnswer: current.preTestAnswer,
      postTestCompleted: current.postTestCompleted,
      postTestAnswer: current.postTestAnswer,
      submitted: current.submitted,
      progress: current.progress,
      totalTestTimeMs: Math.max(
        Number(saved.totalTestTimeMs) || 0,
        Number(current.totalTestTimeMs) || 0,
      ),
      fullName: current.fullName,
      userDocId: current.userDocId ?? saved.userDocId,
      invited: current.invited || saved.invited,
      tasks: UserStudyEvaluatorAnswer.mergeTasksPreservingBrowserTracking(
        saved.tasks,
        current.tasks,
      ),
    })
  }

  toFirestore() {
    return {
      preTestAnswer: this.preTestAnswer,
      consent: this.consent,
      postTestAnswer: this.postTestAnswer,
      preTestCompleted: this.preTestCompleted,
      consentCompleted: this.consentCompleted,
      fullName: this.fullName,
      postTestCompleted: this.postTestCompleted,
      tasks: Object.fromEntries(
        Object.entries(this.tasks).map(([key, value]) => [
          key,
          (value instanceof TaskAnswer
            ? value
            : new TaskAnswer(value)
          ).toFirestore(),
        ]),
      ),
      progress: this.progress,
      total: this.total,
      totalTestTimeMs: this.totalTestTimeMs,
      submitted: this.submitted,
      userDocId: this.userDocId,
      lastUpdate: this.lastUpdate,
      invited: this.invited,
      hidden: this.hidden,
      sessionNotes: this.sessionNotes,
    }
  }
}
