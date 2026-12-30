import { NasaTlxAnswer } from '@/ux/UserTest/models/NasaTlxAnswer'
import { TamAnswer } from '@/ux/UserTest/models/TamAnswer'
import SartAnswer from '@/ux/UserTest/models/SartAnswer'

export default class TaskAnswer {
  constructor({
    taskId,
    taskAnswer,
    taskObservations,
    taskTime,
    completed,
    attempted,
    participantCompleted,
    completedOverridden,
    completedOverriddenAt,
    completedOverriddenBy,
    tipPressCount,
    audioRecordURL,
    moderatorAudioURL,
    screenRecordURL,
    webcamRecordURL,
    browserTrackingURL,
    irisTrackingData,
    postAnswer,
    susAnswers,
    nasaTlxAnswers,
    tamAnswers,
    sartAnswers,
    sentimentDocId,
    multimodalSentimentDocId,
    screenSize,
    audioSize,
    webcamSize,
    browserTrackingSize,
    browserTrackingSummary,
    markers,
    segments,
    syncedStart,
    startedAt,
    endedAt,
    participationMode,
  } = {}) {
    this.taskId = taskId ?? null
    this.taskAnswer = taskAnswer ?? ''
    this.taskObservations = taskObservations ?? ''
    this.taskTime = taskTime ?? null
    this.completed = completed ?? null
    this.attempted = attempted ?? false
    this.participantCompleted = participantCompleted ?? null
    this.completedOverridden = completedOverridden ?? false
    this.completedOverriddenAt = completedOverriddenAt ?? null
    this.completedOverriddenBy = completedOverriddenBy ?? null
    this.tipPressCount = Number.isFinite(tipPressCount) ? tipPressCount : 0
    this.audioRecordURL = audioRecordURL ?? null
    this.moderatorAudioURL = moderatorAudioURL ?? null
    this.screenRecordURL = screenRecordURL ?? null
    this.webcamRecordURL = webcamRecordURL ?? null
    this.browserTrackingURL = browserTrackingURL ?? null
    this.postAnswer = postAnswer ?? null
    this.irisTrackingData = irisTrackingData ?? []
    this.susAnswers = susAnswers ?? []
    this.nasaTlxAnswers = nasaTlxAnswers ?? null
    this.tamAnswers = tamAnswers ?? null

    if (sartAnswers) {
      this.sartAnswers =
        sartAnswers instanceof SartAnswer
          ? sartAnswers
          : new SartAnswer(sartAnswers)
    } else {
      this.sartAnswers = new SartAnswer()
    }
    this.sentimentDocId = sentimentDocId ?? null
    this.multimodalSentimentDocId = multimodalSentimentDocId ?? null
    this.screenSize = screenSize ?? null
    this.audioSize = audioSize ?? null
    this.webcamSize = webcamSize ?? null
    this.browserTrackingSize = browserTrackingSize ?? null
    this.browserTrackingSummary = browserTrackingSummary ?? null
    this.markers = markers ?? []
    this.segments = segments ?? []
    this.syncedStart = syncedStart ?? false
    // Server epoch milliseconds. Absent on desktop-only attempts.
    this.startedAt = startedAt ?? null
    this.endedAt = endedAt ?? null
    // "mobile-task-instructions" when the server accepted the outcome.
    this.participationMode = participationMode ?? null
  }

  static toModel(data) {
    return new TaskAnswer(data)
  }

  /**
   * Keep server-written browser tracking artifacts when the local task never
   * loaded them (ingest runs out-of-band from the study client).
   *
   * @param {TaskAnswer|object} local
   * @param {TaskAnswer|object|null|undefined} server
   * @returns {TaskAnswer}
   */
  static withPreservedBrowserTracking(local, server) {
    const task =
      local instanceof TaskAnswer ? local : TaskAnswer.toModel(local || {})
    if (!server || task.browserTrackingURL) return task
    const saved =
      server instanceof TaskAnswer ? server : TaskAnswer.toModel(server)
    if (!saved.browserTrackingURL) return task
    task.browserTrackingURL = saved.browserTrackingURL
    if (task.browserTrackingSize == null) {
      task.browserTrackingSize = saved.browserTrackingSize ?? null
    }
    if (task.browserTrackingSummary == null) {
      task.browserTrackingSummary = saved.browserTrackingSummary ?? null
    }
    return task
  }

  /**
   * Keep an admin completion override when a participant save would otherwise
   * replace the task with the original self-reported outcome.
   *
   * @param {TaskAnswer|object} local
   * @param {TaskAnswer|object|null|undefined} server
   * @returns {TaskAnswer}
   */
  static withPreservedAdminCompletionOverride(local, server) {
    const task =
      local instanceof TaskAnswer ? local : TaskAnswer.toModel(local || {})
    if (!server) return task
    const saved =
      server instanceof TaskAnswer ? server : TaskAnswer.toModel(server)
    if (saved.completedOverridden !== true) return task

    task.completed = saved.completed
    task.attempted = saved.attempted === true || task.attempted === true
    task.participantCompleted = saved.participantCompleted ?? null
    task.completedOverridden = true
    task.completedOverriddenAt = saved.completedOverriddenAt ?? null
    task.completedOverriddenBy = saved.completedOverriddenBy ?? null
    return task
  }

  toFirestore() {
    let nasaTlxData = null
    if (this.nasaTlxAnswers) {
      nasaTlxData =
        this.nasaTlxAnswers instanceof NasaTlxAnswer
          ? this.nasaTlxAnswers.toFirestore()
          : new NasaTlxAnswer(this.nasaTlxAnswers).toFirestore()
    }

    let tamData = null
    if (this.tamAnswers) {
      tamData =
        this.tamAnswers instanceof TamAnswer
          ? this.tamAnswers.toFirestore()
          : new TamAnswer(this.tamAnswers).toFirestore()
    }

    const payload = {
      taskId: this.taskId,
      taskAnswer: this.taskAnswer,
      taskObservations: this.taskObservations,
      taskTime: this.taskTime,
      completed: this.completed,
      attempted: this.attempted,
      tipPressCount: this.tipPressCount,
      audioRecordURL: this.audioRecordURL,
      moderatorAudioURL: this.moderatorAudioURL,
      screenRecordURL: this.screenRecordURL,
      webcamRecordURL: this.webcamRecordURL,
      postAnswer: this.postAnswer,
      irisTrackingData: this.irisTrackingData,
      susAnswers: this.susAnswers,
      nasaTlxAnswers: nasaTlxData,
      tamAnswers: tamData,
      sartAnswers:
        this.sartAnswers instanceof SartAnswer
          ? this.sartAnswers.toFirestore()
          : this.sartAnswers,
      sentimentDocId: this.sentimentDocId,
      multimodalSentimentDocId: this.multimodalSentimentDocId,
      screenSize: this.screenSize,
      audioSize: this.audioSize,
      webcamSize: this.webcamSize,
      markers: this.markers,
      segments: this.segments,
      syncedStart: this.syncedStart,
    }

    // Omit when unset so a desktop-only save does not write nulls, and does
    // not add the fields when mobile task instructions are off.
    if (this.startedAt != null) payload.startedAt = this.startedAt
    if (this.endedAt != null) payload.endedAt = this.endedAt
    if (this.participationMode != null) {
      payload.participationMode = this.participationMode
    }
    if (this.completedOverridden === true) {
      payload.participantCompleted = this.participantCompleted === true
      payload.completedOverridden = true
      payload.completedOverriddenAt = this.completedOverriddenAt ?? null
      payload.completedOverriddenBy = this.completedOverriddenBy ?? null
    }
    // Same for browser-tracking ingest: never clobber server values with null.
    if (this.browserTrackingURL != null) {
      payload.browserTrackingURL = this.browserTrackingURL
    }
    if (this.browserTrackingSize != null) {
      payload.browserTrackingSize = this.browserTrackingSize
    }
    if (this.browserTrackingSummary != null) {
      payload.browserTrackingSummary = this.browserTrackingSummary
    }
    return payload
  }
}
