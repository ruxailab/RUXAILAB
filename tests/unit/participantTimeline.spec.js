import {
  buildParticipantTimeline,
  stepKeyFor,
  toMillis,
} from '@/shared/utils/participantTimeline'

const at = (minute) => new Date(Date.UTC(2026, 8, 30, 12, minute))
const event = (minute, eventType, details = {}, level = 'info') => ({
  participantLabel: 'P-001',
  occurredAt: at(minute),
  eventType,
  details,
  level,
})

describe('participant timeline', () => {
  const events = [
    event(0, 'STUDY_VIEW_OPENED'),
    event(1, 'CONSENT_ACCEPTED'),
    event(2, 'STRUCTURED_RESPONSE_ACTIVITY', {
      scopeRef: 'preTest',
      items: [{ itemRef: 'preTest:question:0', changes: 1 }],
    }),
    event(3, 'ANSWER_EDITED', { fieldRef: 'preTest:1:answer' }),
    event(4, 'TASK_STARTED', { taskRef: 'task:0', taskType: 'sus' }),
    event(
      5,
      'MEDIA_RECORDING_OUTCOME',
      {
        taskRef: 'task:0',
        mediaType: 'webcam',
        outcome: 'failed',
      },
      'error',
    ),
    event(6, 'STRUCTURED_RESPONSE_ACTIVITY', {
      scopeRef: 'task:0',
      taskType: 'sus',
      items: [
        { itemRef: 'sus:question:0', changes: 2 },
        { itemRef: 'sus:question:1', changes: 1 },
      ],
    }),
    event(7, 'TASK_ATTEMPT_FINISHED', {
      taskRef: 'task:0',
      taskType: 'sus',
      outcome: 'completed',
      taskDurationMs: 90000,
    }),
    event(8, 'TASK_STARTED', { taskRef: 'task:1', taskType: 'post-test' }),
    event(9, 'STRUCTURED_RESPONSE_ACTIVITY', {
      scopeRef: 'postTest',
      items: [{ itemRef: 'postTest:question:0', changes: 1 }],
    }),
    event(10, 'STUDY_SUBMITTED'),
  ]

  it('orders steps by when they happened, regardless of event order', () => {
    const timeline = buildParticipantTimeline([...events].reverse())

    expect(timeline.steps.map((step) => step.key)).toEqual([
      'session',
      'consent',
      'preTest',
      'task:0',
      'task:1',
      'postTest',
      'submitted',
    ])
    expect(timeline.participantLabel).toBe('P-001')
    expect(timeline.submittedAt).toBe(at(10).getTime())
    expect(timeline.firstActivityAt).toBe(at(0).getTime())
  })

  it('summarises answers, tasks and recordings without answer values', () => {
    const steps = Object.fromEntries(
      buildParticipantTimeline(events).steps.map((step) => [step.key, step]),
    )

    expect(steps.preTest.summary).toEqual({ questions: 2 })
    expect(steps['task:0'].summary).toEqual({
      started: true,
      outcome: 'completed',
      durationMs: 90000,
      taskType: 'sus',
      questionnaireUpdates: 3,
      recordings: { webcam: 'failed' },
      browserSignalOutcome: null,
    })
    expect(steps['task:0'].status).toBe('problem')
    expect(steps['task:1'].status).toBe('open')
    expect(steps['task:0'].startedAt).toBe(at(4).getTime())
    expect(steps['task:0'].endedAt).toBe(at(7).getTime())
  })

  it('groups heuristic activity per heuristic', () => {
    expect(
      stepKeyFor({
        eventType: 'QUESTION_RESPONSE_UPDATED',
        details: { questionRef: 'heuristic:2:question:4' },
      }),
    ).toBe('heuristic:2')
    const timeline = buildParticipantTimeline([
      event(1, 'QUESTION_RESPONSE_UPDATED', {
        questionRef: 'heuristic:0:question:0',
      }),
      event(2, 'QUESTION_RESPONSE_UPDATED', {
        questionRef: 'heuristic:0:question:1',
      }),
    ])

    expect(timeline.steps[0]).toMatchObject({
      key: 'heuristic:0',
      summary: { questions: 2 },
      status: 'done',
    })
  })

  it('places returns after consent inside the step in progress', () => {
    const timeline = buildParticipantTimeline([
      event(1, 'CONSENT_ACCEPTED'),
      event(2, 'TASK_STARTED', { taskRef: 'task:0' }),
      event(3, 'STUDY_VIEW_OPENED'),
      event(4, 'TASK_ATTEMPT_FINISHED', {
        taskRef: 'task:0',
        outcome: 'completed',
      }),
      event(5, 'TASK_STARTED', { taskRef: 'task:1' }),
      event(6, 'STUDY_VIEW_OPENED'),
      event(7, 'STUDY_VIEW_OPENED'),
      event(8, 'STRUCTURED_RESPONSE_ACTIVITY', {
        scopeRef: 'preTest',
        items: [{ itemRef: 'preTest:question:0', changes: 1 }],
      }),
    ])

    expect(timeline.steps.map((step) => [step.key, step.returns])).toEqual([
      ['consent', 0],
      ['task:0', 1],
      ['task:1', 2],
      ['preTest', 0],
    ])
    const task = timeline.steps[1]
    expect(task.events.map((item) => item.eventType)).toEqual([
      'TASK_STARTED',
      'STUDY_VIEW_OPENED',
      'TASK_ATTEMPT_FINISHED',
    ])
    expect(timeline.steps[2].endedAt).toBe(at(5).getTime())
  })

  it('attributes a reopened study to the task revisited most recently', () => {
    const timeline = buildParticipantTimeline([
      event(6, 'STUDY_VIEW_OPENED'),
      event(1, 'TASK_STARTED', { taskRef: 'task:0' }),
      event(3, 'TASK_STARTED', { taskRef: 'task:1' }),
      event(2, 'STUDY_VIEW_OPENED'),
      event(5, 'TASK_STARTED', { taskRef: 'task:0' }),
      event(4, 'STUDY_VIEW_OPENED'),
    ])

    expect(
      timeline.steps.map(({ key, returns, endedAt }) => ({
        key,
        returns,
        endedAt,
      })),
    ).toEqual([
      { key: 'task:0', returns: 2, endedAt: at(5).getTime() },
      { key: 'task:1', returns: 1, endedAt: at(3).getTime() },
    ])
  })

  it('uses same-timestamp step activity without depending on input order', () => {
    const timeline = buildParticipantTimeline([
      event(2, 'STUDY_VIEW_OPENED'),
      event(2, 'TASK_STARTED', { taskRef: 'task:0' }),
      event(1, 'CONSENT_ACCEPTED'),
    ])

    expect(timeline.steps.map(({ key, returns }) => [key, returns])).toEqual([
      ['consent', 0],
      ['task:0', 1],
    ])
  })

  it('groups a focus group session start and end into one live session step', () => {
    const live = buildParticipantTimeline([
      { ...event(30, 'SESSION_ENDED'), participantLabel: 'F-001' },
      { ...event(0, 'SESSION_STARTED'), participantLabel: 'F-001' },
    ])
    expect(stepKeyFor(event(0, 'SESSION_STARTED'))).toBe('liveSession')
    expect(live.participantLabel).toBe('F-001')
    expect(live.steps).toHaveLength(1)
    expect(live.steps[0]).toMatchObject({
      kind: 'liveSession',
      status: 'done',
      summary: { ended: true },
      startedAt: at(0).getTime(),
      endedAt: at(30).getTime(),
    })

    const running = buildParticipantTimeline([event(0, 'SESSION_STARTED')])
    expect(running.steps[0]).toMatchObject({
      kind: 'liveSession',
      status: 'open',
      summary: { ended: false },
    })
  })
    it('parses timestamps in various formats with toMillis', () => {
    const millis = 1720958400000
    const sec = 1720958400
    expect(toMillis(null)).toBeNull()
    expect(toMillis(undefined)).toBeNull()
    expect(toMillis('invalid-date')).toBeNull()
    expect(toMillis(millis)).toBe(millis)
    expect(toMillis(new Date(millis))).toBe(millis)
    expect(toMillis({ toMillis: () => millis })).toBe(millis)
    expect(toMillis({ toDate: () => new Date(millis) })).toBe(millis)
    expect(toMillis({ seconds: sec, nanoseconds: 0 })).toBe(millis)
    expect(toMillis({ _seconds: sec, _nanoseconds: 0 })).toBe(millis)
  })

  it('builds timeline correctly when events use plain Firestore timestamps and numbers', () => {
    const t0 = 1720000000000
    const t1 = 1720000060000
    const eventsWithMixedTimestamps = [
      {
        participantLabel: 'P-002',
        eventType: 'CONSENT_ACCEPTED',
        occurredAt: { seconds: Math.floor(t1 / 1000), nanoseconds: 0 },
      },
      {
        participantLabel: 'P-002',
        eventType: 'STUDY_VIEW_OPENED',
        occurredAt: t0,
      },
    ]

    const timeline = buildParticipantTimeline(eventsWithMixedTimestamps)
    expect(timeline.firstActivityAt).toBe(t0)
    expect(timeline.lastActivityAt).toBe(t1)
    expect(timeline.steps).toHaveLength(2)
    expect(timeline.steps[0].startedAt).toBe(t0)
    expect(timeline.steps[1].startedAt).toBe(t1)
  })
})
