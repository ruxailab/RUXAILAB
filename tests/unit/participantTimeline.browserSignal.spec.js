import {
  buildParticipantTimeline,
  stepKeyFor,
} from '@/shared/utils/participantTimeline'

describe('participant timeline browser signal capture', () => {
  it('groups BROWSER_SIGNAL_CAPTURE_ATTACHED under the task step', () => {
    expect(
      stepKeyFor({
        eventType: 'BROWSER_SIGNAL_CAPTURE_ATTACHED',
        details: { taskRef: 'task:1', outcome: 'completed' },
      }),
    ).toBe('task:1')
  })

  it('exposes browserSignalOutcome in the task summary', () => {
    const timeline = buildParticipantTimeline([
      {
        participantLabel: 'P-001',
        occurredAt: new Date('2026-01-01T00:00:00Z'),
        eventType: 'TASK_STARTED',
        details: { taskRef: 'task:0' },
        level: 'info',
      },
      {
        participantLabel: 'P-001',
        occurredAt: new Date('2026-01-01T00:01:00Z'),
        eventType: 'BROWSER_SIGNAL_CAPTURE_ATTACHED',
        details: { taskRef: 'task:0', outcome: 'skipped' },
        level: 'warning',
      },
    ])

    expect(timeline.steps[0].summary.browserSignalOutcome).toBe('skipped')
  })
})
