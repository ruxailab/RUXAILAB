import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import TaskConfiguration from '@/ux/UserTest/components/task-steps/TaskConfiguration.vue'
import en from '@/app/plugins/locales/en.json'

const TextFieldStub = {
  props: ['rules'],
  methods: { validate: () => [] },
  template: '<input />',
}

const mountConfiguration = (modelValue = {}) =>
  mount(TaskConfiguration, {
    props: { modelValue, selectItems: [] },
    global: {
      plugins: [
        createI18n({
          legacy: false,
          locale: 'en',
          fallbackLocale: 'en',
          messages: { en },
        }),
      ],
      stubs: {
        'v-row': { template: '<div><slot /></div>' },
        'v-col': { template: '<div><slot /></div>' },
        'v-text-field': TextFieldStub,
        'v-select': { methods: { validate: () => [] }, template: '<div />' },
        'v-list-item': true,
        'v-list-item-subtitle': true,
        'v-icon': true,
        'v-card': true,
        'v-card-title': true,
        'v-card-text': true,
      },
    },
  })

const findTimeField = (wrapper) =>
  wrapper
    .findAllComponents(TextFieldStub)
    .find((field) => field.attributes('type') === 'number')

const validate = (rules, value) => {
  for (const rule of rules) {
    const result = rule(value)
    if (result !== true) return result
  }
  return true
}

const pressKey = (input, key, keyCode) => {
  const event = new KeyboardEvent('keypress', {
    key,
    keyCode,
    cancelable: true,
  })
  input.element.dispatchEvent(event)
  return event.defaultPrevented
}

describe('TaskConfiguration estimated time', () => {
  it.each(['post-test', 'text-area'])(
    'shows the post question field for %s tasks',
    (taskType) => {
      const wrapper = mountConfiguration({
        taskType,
        estimatedTime: '1.5',
      })

      expect(wrapper.findAllComponents(TextFieldStub)).toHaveLength(3)
    },
  )

  it('accepts decimal minutes such as 1.5', () => {
    const rules = findTimeField(mountConfiguration()).props('rules')

    expect(validate(rules, '1.5')).toBe(true)
    expect(validate(rules, '0.5')).toBe(true)
    expect(validate(rules, '10')).toBe(true)
  })

  it('rejects empty, zero, negative and non-numeric values', () => {
    const rules = findTimeField(mountConfiguration()).props('rules')

    expect(validate(rules, '')).toBe('Field Required')
    expect(validate(rules, '0')).toBe('Must be a positive number')
    expect(validate(rules, '-1')).toBe('Must be a positive number')
    expect(validate(rules, 'abc')).toBe('Must be a positive number')
  })

  it('steps the number input by 0.1 minutes', () => {
    const timeField = findTimeField(mountConfiguration())

    expect(timeField.attributes('min')).toBe('0.1')
    expect(timeField.attributes('step')).toBe('0.1')
  })

  it.each(['', '0', '-1', 'abc'])(
    'does not validate the step for an invalid estimate (%s)',
    (estimatedTime) => {
      const wrapper = mountConfiguration({
        taskType: 'no-answer',
        estimatedTime,
      })

      expect(wrapper.vm.validate()).toBe(false)
      expect(wrapper.emitted('validate').at(-1)).toEqual([false])
    },
  )

  it('validates a positive decimal estimate with an answer type', () => {
    const wrapper = mountConfiguration({
      taskType: 'no-answer',
      estimatedTime: '1.5',
    })

    expect(wrapper.vm.validate()).toBe(true)
    expect(wrapper.emitted('validate').at(-1)).toEqual([true])
  })

  it('lets one decimal point be typed', async () => {
    const input = findTimeField(mountConfiguration()).find('input')

    await input.setValue('1')
    expect(pressKey(input, '.', 190)).toBe(false)
    expect(pressKey(input, '5', 53)).toBe(false)
    expect(pressKey(input, 'a', 97)).toBe(true)
    expect(pressKey(input, 'Delete', 46)).toBe(false)

    await input.setValue('1.5')
    expect(pressKey(input, '.', 190)).toBe(true)
  })
})
