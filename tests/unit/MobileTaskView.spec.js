import { flushPromises, shallowMount } from '@vue/test-utils'
import { onDisconnect, onValue } from 'firebase/database'
import MobileTaskView from '@/views/public/MobileTaskView.vue'
import { submitMobileTaskOutcome } from '@/ux/UserTest/services/mobileTaskCompanionClient'

jest.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }))
jest.mock('@/app/plugins/firebase', () => ({ database: {} }))
jest.mock('@/ux/UserTest/services/mobileTaskCompanionClient', () => ({
  submitMobileTaskOutcome: jest.fn(),
}))
jest.mock('firebase/database', () => ({
  onDisconnect: jest.fn(),
  onValue: jest.fn(),
  ref: jest.fn((_, path) => path),
  remove: jest.fn(),
  set: jest.fn(),
}))

const container = { template: '<div><slot /></div>' }
const button = {
  props: ['disabled'],
  template: '<button :disabled="disabled"><slot /></button>',
}
const task = (index) => ({
  state: 'active',
  title: `Task ${index + 1}`,
  taskNumber: index + 1,
  taskIndex: index,
  taskId: `task-${index}`,
  attemptId: (index + 1).toString(16).repeat(32),
})

describe('MobileTaskView outcome retries', () => {
  let wrapper
  let publish
  let disconnect
  let finishSubmit
  let failSubmit

  beforeEach(() => {
    onDisconnect.mockReturnValue({ remove: jest.fn(), cancel: jest.fn() })
    onValue.mockImplementation((_, onSnapshot, onError) => {
      publish = (payload) =>
        onSnapshot({ exists: () => payload != null, val: () => payload })
      disconnect = onError
      return jest.fn()
    })
    submitMobileTaskOutcome.mockImplementationOnce(
      () =>
        new Promise((resolve, reject) => {
          finishSubmit = resolve
          failSubmit = reject
        }),
    )
    wrapper = shallowMount(MobileTaskView, {
      props: {
        studyId: 'study',
        participantUid: 'participant',
        token: 'ab'.repeat(32),
      },
      global: {
        directives: { safeHtml: () => {} },
        stubs: {
          VContainer: container,
          VCard: container,
          VCardText: container,
          VBtn: button,
          VProgressCircular: true,
        },
      },
    })
  })

  afterEach(() => wrapper.unmount())

  const submit = async () => {
    publish(task(0))
    await flushPromises()
    await wrapper.findAll('button')[0].trigger('click')
    expect(submitMobileTaskOutcome).toHaveBeenCalledWith(
      expect.objectContaining({
        taskId: task(0).taskId,
        attemptId: task(0).attemptId,
        outcome: 'not_completed',
      }),
    )
  }

  it('does not offer to retry a failed outcome against the next task', async () => {
    await submit()
    publish(task(1))
    failSubmit(new Error('Disconnected'))
    await flushPromises()

    // On the old path, Retry submits task 1's choice for task 2.
    const retry = wrapper
      .findAll('button')
      .find((control) => control.text() === 'MobileTask.retry')
    if (retry) await retry.trigger('click')
    expect(submitMobileTaskOutcome).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('Task 2')
    expect(retry).toBeUndefined()

    submitMobileTaskOutcome.mockResolvedValueOnce({
      accepted: true,
      outcome: 'completed',
      attemptId: task(1).attemptId,
    })
    await wrapper.findAll('button')[1].trigger('click')
    await flushPromises()
    expect(submitMobileTaskOutcome).toHaveBeenLastCalledWith(
      expect.objectContaining({
        attemptId: task(1).attemptId,
        outcome: 'completed',
      }),
    )
  })

  it.each([
    ['waiting', { state: 'waiting' }],
    ['completed', { state: 'completed' }],
    ['ended', null],
  ])(
    'keeps the %s view when an in-flight outcome fails',
    async (state, payload) => {
      await submit()
      publish(payload)
      failSubmit(new Error('Disconnected'))
      await flushPromises()

      expect(wrapper.text()).toContain(`MobileTask.${state}Title`)
      expect(wrapper.text()).not.toContain('MobileTask.retry')
    },
  )

  it('reconnects rather than resubmitting after the active task clears', async () => {
    await submit()
    failSubmit(new Error('Disconnected'))
    await flushPromises()
    publish({ state: 'waiting' })
    disconnect()
    await flushPromises()
    await wrapper.get('button').trigger('click')
    await flushPromises()

    expect(submitMobileTaskOutcome).toHaveBeenCalledTimes(1)
    expect(onValue).toHaveBeenCalledTimes(2)
  })

  it('shows the saved confirmation when its own outcome moves the view to waiting', async () => {
    await submit()
    publish({ state: 'waiting' })
    finishSubmit({
      accepted: true,
      outcome: 'not_completed',
      attemptId: task(0).attemptId,
    })
    await flushPromises()

    expect(wrapper.text()).toContain('MobileTask.notCompletedSaved')
  })

  it('still retries the same outcome for the same attempt', async () => {
    await submit()
    failSubmit(new Error('Disconnected'))
    await flushPromises()

    expect(wrapper.text()).toContain('MobileTask.retry')
    submitMobileTaskOutcome.mockResolvedValueOnce({
      accepted: true,
      outcome: 'not_completed',
      attemptId: task(0).attemptId,
    })
    await wrapper.get('button').trigger('click')
    await flushPromises()

    expect(submitMobileTaskOutcome).toHaveBeenCalledTimes(2)
    expect(submitMobileTaskOutcome.mock.calls[1]).toEqual(
      submitMobileTaskOutcome.mock.calls[0],
    )
    expect(wrapper.text()).toContain('MobileTask.notCompletedSaved')
  })
})
