import { mount } from '@vue/test-utils'

jest.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key) => key }),
  createI18n: () => ({ global: { t: (key) => key, locale: 'en' } }),
}))
// The recorders are stubbed, but their modules still import Firebase.
jest.mock('@/app/plugins/firebase/index', () => ({
  auth: {},
  db: {},
  storage: {},
  database: {},
  fbFunctions: {},
}))

// TaskStep declares a MediaStream prop, and jsdom has no MediaStream. Define
// one before the component module loads.
globalThis.MediaStream ??= class MediaStream {}
const TaskStep = require('@/ux/UserTest/components/steps/TaskStep.vue').default

const ShowInfo = {
  props: ['title'],
  template:
    '<div><h1 class="page-title">{{ title }}</h1><slot name="content" /></div>',
}

const inputStub = (tag) => ({
  props: ['modelValue', 'label'],
  emits: ['update:modelValue'],
  template: `<${tag} class="${tag}-stub" :aria-label="label" :value="modelValue" @input="$emit('update:modelValue', $event.target.value)" />`,
})

const task = (taskType, extra = {}) => ({
  taskName: 'Find the return policy',
  taskDescription: '<p>Look around the shop.</p>',
  taskType,
  hasAudioRecord: false,
  hasScreenRecord: false,
  hasCamRecord: false,
  hasEye: false,
  ...extra,
})

const mountTaskStep = (props) =>
  mount(TaskStep, {
    props: { preview: true, taskIndex: 0, testId: 'study-1', ...props },
    global: {
      mocks: { $vuetify: { display: { xs: false, smAndUp: true } } },
      directives: { safeHtml: () => {} },
      stubs: {
        ShowInfo,
        Timer: true,
        TipButton: true,
        AudioVisualizer: true,
        AudioRecorder: true,
        VideoRecorder: true,
        ScreenRecorder: true,
        ScreenShareInstructions: true,
        'v-text-field': inputStub('input'),
        'v-textarea': inputStub('textarea'),
      },
    },
  })

// Preview mode walks the same stages a participant sees.
const openTaskScreen = async (wrapper) => {
  wrapper.vm.movePreviewStep(1)
  await wrapper.vm.$nextTick()
}
const openPageAfterTask = async (wrapper) => {
  wrapper.vm.showLastPreviewStep()
  await wrapper.vm.$nextTick()
}

const answerField = (wrapper) =>
  wrapper.find('[aria-label="UserTestView.TaskStep.answerLabel"]')
const commentField = (wrapper) =>
  wrapper.find('[aria-label="UserTestView.TaskStep.observationLabel"]')
const title = (wrapper) => wrapper.find('.page-title').text()

describe('TaskStep typed answers', () => {
  describe('Short Answer', () => {
    const shortAnswer = task('post-test', {
      postQuestion: 'How many days do you have to return an item?',
    })

    it('shows the question and a text field on the comment page', async () => {
      const wrapper = mountTaskStep({ task: shortAnswer })
      await openPageAfterTask(wrapper)

      expect(title(wrapper)).toBe('UserTestView.TaskStep.answerAndCommentTitle')
      expect(
        wrapper.find('[data-testid="task-post-question"]').text(),
      ).toBe('How many days do you have to return an item?')
      expect(
        wrapper
          .find('[data-testid="task-post-question"]')
          .element.compareDocumentPosition(answerField(wrapper).element) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(answerField(wrapper).element.tagName).toBe('INPUT')
      expect(commentField(wrapper).exists()).toBe(true)
    })

    it('saves what the participant types as the post answer', async () => {
      const wrapper = mountTaskStep({ task: shortAnswer })
      await openPageAfterTask(wrapper)

      await answerField(wrapper).setValue('30 days')

      expect(wrapper.emitted('update:postAnswer')).toEqual([['30 days']])
      expect(wrapper.emitted('update:taskAnswer')).toBeUndefined()
    })

    it('keeps the timed task screen free of answer fields', async () => {
      const wrapper = mountTaskStep({ task: shortAnswer })
      await openTaskScreen(wrapper)

      expect(answerField(wrapper).exists()).toBe(false)
    })
  })

  describe('Paragraph Answer', () => {
    const paragraph = task('text-area', {
      postQuestion: 'What did you think of the experience?',
    })

    it('shows the textarea on the comment page, not on the task screen', async () => {
      const wrapper = mountTaskStep({ task: paragraph })

      await openTaskScreen(wrapper)
      expect(answerField(wrapper).exists()).toBe(false)

      await openPageAfterTask(wrapper)
      expect(title(wrapper)).toBe('UserTestView.TaskStep.answerAndCommentTitle')
      expect(answerField(wrapper).element.tagName).toBe('TEXTAREA')
      expect(commentField(wrapper).exists()).toBe(true)
      expect(
        wrapper.find('[data-testid="task-post-question"]').text(),
      ).toBe('What did you think of the experience?')
    })

    it('saves what the participant types as the task answer', async () => {
      const wrapper = mountTaskStep({ task: paragraph, taskAnswer: '' })
      await openPageAfterTask(wrapper)

      await answerField(wrapper).setValue('The second one is cheaper.')

      expect(wrapper.emitted('update:taskAnswer')).toEqual([
        ['The second one is cheaper.'],
      ])
    })
  })

  it('keeps only the optional comment for tasks without a typed answer', async () => {
    const wrapper = mountTaskStep({ task: task('no-answer') })
    await openPageAfterTask(wrapper)

    expect(title(wrapper)).toBe('UserTestView.TaskStep.observationTitle')
    expect(answerField(wrapper).exists()).toBe(false)
    expect(commentField(wrapper).exists()).toBe(true)
  })
})
