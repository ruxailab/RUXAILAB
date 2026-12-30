import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import TaskAdvancedOptions from '@/ux/UserTest/components/task-steps/TaskAdvancedOptions.vue'
import en from '@/app/plugins/locales/en.json'

const mockStore = { getters: {} }
jest.mock('vuex', () => ({ useStore: () => mockStore }))

const i18n = createI18n({
  legacy: false,
  locale: 'en',
  messages: { en },
})

const optionCardStub = {
  props: ['modelValue', 'icon', 'title', 'description', 'warning'],
  template: `
    <div class="option-card-stub" :data-title="title" :data-enabled="modelValue">
      <button
        class="toggle"
        @click="$emit('update:modelValue', !modelValue); $emit('change')"
      />
    </div>
  `,
}

const mountOptions = (task = {}) =>
  mount(TaskAdvancedOptions, {
    props: {
      modelValue: {
        hasEye: false,
        hasScreenRecord: false,
        hasCamRecord: false,
        hasAudioRecord: false,
        taskLink: null,
        ...task,
      },
    },
    global: {
      plugins: [i18n],
      stubs: {
        TaskOptionToggleCard: optionCardStub,
        'v-alert': { template: '<div><slot /></div>' },
        'v-alert-title': true,
      },
    },
  })

const lastPayload = (wrapper) => wrapper.emitted('update:modelValue').at(-1)[0]

beforeEach(() => {
  mockStore.getters = { test: { subType: 'USER_UNMODERATED' } }
})

describe('TaskAdvancedOptions', () => {
  it('renders the four always-available options', () => {
    const wrapper = mountOptions()
    const titles = wrapper
      .findAll('.option-card-stub')
      .map((card) => card.attributes('data-title'))

    expect(titles).toEqual([
      en.switches.eyeTracker,
      en.switches.screenRecord,
      en.switches.camera,
      en.switches.audioRecord,
    ])
  })

  it('enables screen and camera recording when eye tracking is enabled', async () => {
    const wrapper = mountOptions()

    await wrapper.findAll('.toggle')[0].trigger('click')

    const task = lastPayload(wrapper)
    expect(task.hasEye).toBe(true)
    expect(task.hasScreenRecord).toBe(true)
    expect(task.hasCamRecord).toBe(true)
    expect(wrapper.emitted('validate').at(-1)).toEqual([true])
  })

  it('disables eye tracking when screen recording is turned off', async () => {
    const wrapper = mountOptions({ hasEye: true, hasScreenRecord: true })

    await wrapper.findAll('.toggle')[1].trigger('click')

    const task = lastPayload(wrapper)
    expect(task.hasScreenRecord).toBe(false)
    expect(task.hasEye).toBe(false)
  })

  it.each([
    ['USER_UNMODERATED', { hasAudioRecord: true }, true],
    ['USER_MODERATED', { hasAudioRecord: true }, false],
    ['USER_UNMODERATED', { hasCamRecord: true }, false],
  ])('mentions AI summaries for %s with %j: %s', (subType, task, shown) => {
    mockStore.getters.test.subType = subType

    const text = mountOptions(task).text()

    expect(text).toContain(en.CreateTask.advanced.privacyItem1)
    expect(text.includes(en.CreateTask.advanced.privacyItemAiSummary)).toBe(
      shown,
    )
  })
})
