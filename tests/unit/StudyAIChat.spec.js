import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import StudyAIChat from '@/features/ux_creation/components/StudyAIChat.vue'
import en from '@/app/plugins/locales/en.json'

const stubs = {
  VTextarea: {
    props: ['modelValue', 'disabled'],
    emits: ['update:modelValue'],
    template:
      '<textarea :value="modelValue" :disabled="disabled" @input="$emit(\'update:modelValue\', $event.target.value)" />',
  },
  VBtn: {
    props: ['disabled'],
    template: '<button type="submit" :disabled="disabled"><slot /></button>',
  },
  VProgressCircular: true,
  VIcon: true,
}

const mountChat = (props = {}) =>
  mount(StudyAIChat, {
    props: {
      messages: [{ role: 'user', text: 'Create a card sort' }],
      ...props,
    },
    global: {
      plugins: [createI18n({ legacy: false, locale: 'en', messages: { en } })],
      stubs,
    },
  })

const pressEnter = (wrapper) =>
  wrapper.find('textarea').trigger('keydown', { key: 'Enter' })

describe('StudyAIChat composer', () => {
  it('lets the user type while a reply is loading but not send it', async () => {
    const wrapper = mountChat({ loading: true })
    const input = wrapper.find('textarea')

    expect(input.attributes('disabled')).toBeUndefined()
    await input.setValue('Add a card called Sofa')
    await pressEnter(wrapper)

    expect(wrapper.emitted('send')).toBeUndefined()
    expect(input.element.value).toBe('Add a card called Sofa')
    expect(wrapper.find('button').attributes('disabled')).toBeDefined()
  })

  it('sends the message typed during loading once the reply arrives', async () => {
    const wrapper = mountChat({ loading: true })
    await wrapper.find('textarea').setValue('Add a card called Sofa')

    await wrapper.setProps({ loading: false })
    await pressEnter(wrapper)

    expect(wrapper.emitted('send')).toEqual([['Add a card called Sofa']])
    expect(wrapper.find('textarea').element.value).toBe('')
  })

  it('keeps the input disabled when the composer is disabled', () => {
    const wrapper = mountChat({ composerDisabled: true })

    expect(wrapper.find('textarea').attributes('disabled')).toBeDefined()
  })
})
