import { flushPromises, shallowMount } from '@vue/test-utils'
import { reactive } from 'vue'
import { createI18n } from 'vue-i18n'
import { useStore } from 'vuex'
import DeleteStudyButton from '@/features/super/DeleteStudyButton.vue'
import en from '@/app/plugins/locales/en.json'

jest.mock('vuex', () => ({ useStore: jest.fn() }))

describe('Superadmin study deletion', () => {
  let wrapper
  let store

  beforeEach(() => {
    store = {
      getters: reactive({ user: { accessLevel: 0 } }),
      dispatch: jest.fn().mockResolvedValue(),
    }
    useStore.mockReturnValue(store)
  })
  afterEach(() => wrapper?.unmount())

  const mountButton = () => {
    wrapper = shallowMount(DeleteStudyButton, {
      props: { study: { id: 'chosen-study', testTitle: 'Chosen study' } },
      global: {
        plugins: [
          createI18n({ legacy: false, locale: 'en', messages: { en } }),
        ],
        renderStubDefaultSlot: true,
        stubs: {
          VBtn: {
            name: 'VBtn',
            props: ['disabled', 'loading'],
            emits: ['click'],
            template:
              '<button :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>',
          },
          VDialog: {
            props: ['modelValue'],
            template: '<div v-if="modelValue"><slot /></div>',
          },
          VCard: true,
          VCardTitle: true,
          VCardText: true,
          VCardActions: true,
          VSpacer: true,
          VAlert: true,
          VTooltip: {
            template: '<span><slot name="activator" :props="{}" /></span>',
          },
        },
      },
    })
  }
  const openDialog = () =>
    wrapper.find('[aria-label="Delete study"]').trigger('click')
  const confirmButton = () =>
    wrapper.findAll('button').find((button) => button.text() === 'Delete')

  it.each([1, 2, null])(
    'does not expose this action for access level %s',
    (accessLevel) => {
      store.getters.user = accessLevel === null ? null : { accessLevel }
      mountButton()

      expect(wrapper.find('[aria-label="Delete study"]').exists()).toBe(false)
      expect(store.dispatch).not.toHaveBeenCalled()
    },
  )

  it('requires confirmation naming the chosen study before deletion', async () => {
    mountButton()
    await openDialog()

    expect(wrapper.text()).toContain('Chosen study')
    expect(wrapper.text()).toContain('chosen-study')
    expect(wrapper.text()).toContain('cannot be undone')
    expect(store.dispatch).not.toHaveBeenCalled()
    await confirmButton().trigger('click')
    await flushPromises()

    expect(store.dispatch).toHaveBeenCalledWith('deleteStudy', {
      id: 'chosen-study',
      testTitle: 'Chosen study',
    })
    expect(wrapper.emitted('deleted')).toEqual([['chosen-study']])
  })

  it('allows cancellation without deleting anything', async () => {
    mountButton()
    await openDialog()
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'Cancel')
      .trigger('click')

    expect(store.dispatch).not.toHaveBeenCalled()
    expect(wrapper.emitted('deleted')).toBeUndefined()
  })

  it('keeps failures visible without reporting success', async () => {
    store.dispatch.mockRejectedValue(new Error('permission-denied'))
    mountButton()
    await openDialog()
    await confirmButton().trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('The study could not be deleted.')
    expect(wrapper.text()).toContain('permission-denied')
    expect(wrapper.emitted('deleted')).toBeUndefined()
    expect(confirmButton().attributes('disabled')).toBeUndefined()
  })

  it('checks the current role again when confirming', async () => {
    mountButton()
    await openDialog()
    store.getters.user.accessLevel = 1
    await wrapper.vm.$nextTick()
    wrapper
      .findAllComponents({ name: 'VBtn' })
      .find((button) => button.text() === 'Delete')
      .vm.$emit('click')
    await flushPromises()

    expect(store.dispatch).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Only a superadmin')
  })

  it('prevents duplicate submissions while deletion is pending', async () => {
    let finish
    store.dispatch.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    mountButton()
    await openDialog()
    const confirm = wrapper
      .findAllComponents({ name: 'VBtn' })
      .find((button) => button.text() === 'Delete')
    confirm.vm.$emit('click')
    confirm.vm.$emit('click')
    expect(store.dispatch).toHaveBeenCalledTimes(1)
    finish()
    await flushPromises()
  })
})
