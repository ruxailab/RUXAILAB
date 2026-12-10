import { useFocusGroupFinalization } from '@/ux/FocusGroup/composables/useFocusGroupFinalization'

const setup = () => {
  const steps = {
    closeRoom: jest.fn().mockResolvedValue(),
    captureRecord: jest.fn().mockResolvedValue({
      answersDocId: 'answers-1',
      session: { sessionId: 'session-1', endedAt: 42 },
    }),
    saveRecord: jest.fn().mockResolvedValue(),
    finishScheduledSession: jest.fn().mockResolvedValue(),
  }
  return { steps, ...useFocusGroupFinalization(steps) }
}

describe('useFocusGroupFinalization', () => {
  it('retries saving the original snapshot without closing the room again', async () => {
    const { steps, finalizeSession, finalizing, canRetryFinalization } = setup()
    steps.saveRecord.mockRejectedValueOnce(new Error('write failed'))

    await expect(finalizeSession()).rejects.toThrow('write failed')
    expect(finalizing.value).toBe(false)
    expect(canRetryFinalization.value).toBe(true)
    expect(steps.finishScheduledSession).not.toHaveBeenCalled()

    await expect(finalizeSession()).resolves.toBe(true)
    expect(steps.closeRoom).toHaveBeenCalledTimes(1)
    expect(steps.captureRecord).toHaveBeenCalledTimes(1)
    expect(steps.saveRecord).toHaveBeenCalledTimes(2)
    expect(steps.saveRecord.mock.calls[1][0]).toBe(
      steps.saveRecord.mock.calls[0][0],
    )
    expect(steps.finishScheduledSession).toHaveBeenCalledTimes(1)
    expect(canRetryFinalization.value).toBe(false)
  })

  it('retries only the scheduled session update after responses were saved', async () => {
    const { steps, finalizeSession, canRetryFinalization } = setup()
    steps.finishScheduledSession.mockRejectedValueOnce(new Error('offline'))

    await expect(finalizeSession()).rejects.toThrow('offline')
    expect(canRetryFinalization.value).toBe(true)

    await expect(finalizeSession()).resolves.toBe(true)
    expect(steps.saveRecord).toHaveBeenCalledTimes(1)
    expect(steps.finishScheduledSession).toHaveBeenCalledTimes(2)
  })

  it('uses the regular End action after a failure before the room closes', async () => {
    const { steps, finalizeSession, canRetryFinalization } = setup()
    steps.closeRoom.mockRejectedValueOnce(new Error('could not end'))

    await expect(finalizeSession()).rejects.toThrow('could not end')
    expect(canRetryFinalization.value).toBe(false)
    expect(steps.saveRecord).not.toHaveBeenCalled()

    await expect(finalizeSession()).resolves.toBe(true)
    expect(steps.closeRoom).toHaveBeenCalledTimes(2)
  })

  it('does not start duplicate writes while a close is in flight or after success', async () => {
    const { steps, finalizeSession, finalizing } = setup()
    let finishClose
    steps.closeRoom.mockReturnValue(
      new Promise((resolve) => {
        finishClose = resolve
      }),
    )

    const firstAttempt = finalizeSession()
    expect(finalizing.value).toBe(true)
    await expect(finalizeSession()).resolves.toBe(false)
    finishClose()
    await expect(firstAttempt).resolves.toBe(true)
    await expect(finalizeSession()).resolves.toBe(false)
    expect(steps.closeRoom).toHaveBeenCalledTimes(1)
    expect(steps.saveRecord).toHaveBeenCalledTimes(1)
  })
})
