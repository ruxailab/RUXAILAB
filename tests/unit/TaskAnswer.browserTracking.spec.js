import TaskAnswer from '@/ux/UserTest/models/TaskAnswer'
import UserStudyEvaluatorAnswer from '@/ux/UserTest/models/UserStudyEvaluatorAnswer'

describe('TaskAnswer browser tracking fields', () => {
  it('serializes browserTracking fields to Firestore when set', () => {
    const answer = new TaskAnswer({
      browserTrackingURL: 'https://storage.example/signals.ndjson',
      browserTrackingSize: 1234,
      browserTrackingSummary: {
        eventCount: 10,
        clickCount: 2,
        moveCount: 8,
        durationMs: 5000,
        viewport: { w: 1280, h: 720 },
        sessionStartedAt: 100,
      },
    })

    expect(answer.toFirestore()).toMatchObject({
      browserTrackingURL: 'https://storage.example/signals.ndjson',
      browserTrackingSize: 1234,
      browserTrackingSummary: {
        eventCount: 10,
        clickCount: 2,
        moveCount: 8,
        durationMs: 5000,
        viewport: { w: 1280, h: 720 },
        sessionStartedAt: 100,
      },
    })
  })

  it('omits unset browserTracking fields so null does not clobber server values', () => {
    const payload = new TaskAnswer({ taskAnswer: 'done' }).toFirestore()
    expect(payload).not.toHaveProperty('browserTrackingURL')
    expect(payload).not.toHaveProperty('browserTrackingSize')
    expect(payload).not.toHaveProperty('browserTrackingSummary')
  })

  it('preserves server browserTracking onto a local task that never loaded them', () => {
    const local = new TaskAnswer({ taskAnswer: 'local' })
    const server = new TaskAnswer({
      browserTrackingURL: 'https://storage.example/signals.ndjson',
      browserTrackingSize: 99,
      browserTrackingSummary: { eventCount: 3 },
    })

    const merged = TaskAnswer.withPreservedBrowserTracking(local, server)
    expect(merged.browserTrackingURL).toBe(
      'https://storage.example/signals.ndjson',
    )
    expect(merged.browserTrackingSize).toBe(99)
    expect(merged.browserTrackingSummary).toEqual({ eventCount: 3 })
    expect(merged.taskAnswer).toBe('local')
  })
})

describe('UserStudyEvaluatorAnswer browser tracking merge', () => {
  it('keeps server browserTracking when mergeProgress applies a local task without them', () => {
    const saved = {
      userDocId: 'u1',
      tasks: {
        0: {
          taskAnswer: 'old',
          browserTrackingURL: 'https://storage.example/a.ndjson',
          browserTrackingSize: 10,
          browserTrackingSummary: { eventCount: 1 },
        },
      },
    }
    const current = {
      userDocId: 'u1',
      submitted: true,
      tasks: {
        0: { taskAnswer: 'new', completed: true },
      },
    }

    const merged = UserStudyEvaluatorAnswer.mergeProgress(saved, current)
    expect(merged.tasks[0].taskAnswer).toBe('new')
    expect(merged.tasks[0].completed).toBe(true)
    expect(merged.tasks[0].browserTrackingURL).toBe(
      'https://storage.example/a.ndjson',
    )
    expect(merged.toFirestore().tasks[0].browserTrackingURL).toBe(
      'https://storage.example/a.ndjson',
    )
  })
})
