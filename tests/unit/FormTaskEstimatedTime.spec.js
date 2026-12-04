import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import FormTask from '@/ux/UserTest/components/FormTask.vue'
import TaskConfiguration from '@/ux/UserTest/components/task-steps/TaskConfiguration.vue'
import en from '@/app/plugins/locales/en.json'

const StepperStub = {
  name: 'VStepper',
  props: ['modelValue'],
  emits: ['update:modelValue'],
  template: '<div><slot /></div>',
}

const TextFieldStub = {
  name: 'VTextField',
  props: ['modelValue', 'rules'],
  emits: ['update:modelValue'],
  methods: { validate: () => [] },
  template: '<input />',
}

const mountForm = (estimatedTime) =>
  mount(FormTask, {
    props: {
      task: {
        taskName: 'Task',
        taskDescription: 'Description',
        taskType: 'no-answer',
        estimatedTime,
      },
    },
    global: {
      plugins: [createI18n({ legacy: false, locale: 'en', messages: { en } })],
      stubs: {
        TaskBasicInfo: {
          methods: {
            checkTaskNameValidation: () => true,
            checkDescriptionValidation: () => true,
          },
          template: '<div />',
        },
        TaskAdvancedOptions: {
          methods: { validate: () => true },
          template: '<div />',
        },
        TaskPreview: true,
        AnswerTypePreview: true,
        VStepper: StepperStub,
        VStepperHeader: { template: '<div><slot /></div>' },
        VStepperItem: true,
        VDivider: true,
        VCardText: { template: '<div><slot /></div>' },
        VBtn: { template: '<button><slot /></button>' },
        VRow: { template: '<div><slot /></div>' },
        VCol: { template: '<div><slot /></div>' },
        VTextField: TextFieldStub,
        VSelect: { methods: { validate: () => [] }, template: '<div />' },
        VListItem: true,
        VListItemSubtitle: true,
        VIcon: true,
        VCard: true,
        VCardTitle: true,
      },
    },
  })

const stepper = (wrapper) => wrapper.findComponent(StepperStub)
const next = (wrapper) => wrapper.find('.stepper-actions__right button')

describe('FormTask estimated time validation', () => {
  it.each(['', '0', '-1', 'abc'])(
    'blocks advancing and jumping to save with an invalid estimate (%s)',
    async (estimatedTime) => {
      const wrapper = mountForm(estimatedTime)

      stepper(wrapper).vm.$emit('update:modelValue', '4')
      await wrapper.vm.$nextTick()
      expect(stepper(wrapper).props('modelValue')).toBe('2')

      await next(wrapper).trigger('click')
      expect(stepper(wrapper).props('modelValue')).toBe('2')
      stepper(wrapper).vm.$emit('update:modelValue', '4')
      await wrapper.vm.$nextTick()
      expect(stepper(wrapper).props('modelValue')).toBe('2')
      expect(wrapper.emitted('validate')).toBeUndefined()
    },
  )

  it('allows advancing and saving after correcting the estimate', async () => {
    const wrapper = mountForm('')

    await next(wrapper).trigger('click')
    const configuration = wrapper.findComponent(TaskConfiguration)
    const timeField = configuration
      .findAllComponents(TextFieldStub)
      .find((field) => field.attributes('type') === 'number')
    timeField.vm.$emit('update:modelValue', '1.5')
    await wrapper.vm.$nextTick()

    await next(wrapper).trigger('click')
    expect(stepper(wrapper).props('modelValue')).toBe('3')
    await next(wrapper).trigger('click')
    expect(stepper(wrapper).props('modelValue')).toBe('4')
    await next(wrapper).trigger('click')
    expect(wrapper.emitted('validate')[0][0].estimatedTime).toBe('1.5')
  })

  it('rechecks the estimate at save and returns to configuration if invalid', async () => {
    const wrapper = mountForm('1.5')

    await next(wrapper).trigger('click')
    const task = wrapper.emitted('update:task').at(-1)[0]
    await next(wrapper).trigger('click')
    await next(wrapper).trigger('click')
    task.estimatedTime = '0'

    await next(wrapper).trigger('click')
    expect(stepper(wrapper).props('modelValue')).toBe('2')
    expect(wrapper.emitted('validate')).toBeUndefined()
  })

  it('allows returning to basic information with an invalid estimate', async () => {
    const wrapper = mountForm('')

    await next(wrapper).trigger('click')
    stepper(wrapper).vm.$emit('update:modelValue', '1')
    await wrapper.vm.$nextTick()
    expect(stepper(wrapper).props('modelValue')).toBe('1')
  })
})
