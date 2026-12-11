import { shallowMount } from '@vue/test-utils'
import UserTestVariables from '@/ux/UserTest/components/UserVariables.vue'
import SharedVariables from '@/shared/components/UserVariables.vue'

jest.mock('vuex', () => ({
  useStore: () => ({ getters: { test: {} } }),
}))
jest.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }))

const mountVariables = (component, type) =>
  shallowMount(component, {
    props: { type },
    global: {
      mocks: {
        $t: (key) => key,
        $vuetify: { theme: { current: { colors: {} } } },
      },
      stubs: {
        'v-form': {
          template: '<form><slot /></form>',
          methods: { resetValidation() {}, validate() {} },
        },
      },
    },
  })

const addVariable = async (wrapper, title, variableType, link) => {
  wrapper.vm.showModal()
  wrapper.vm.newItem = title
  if (variableType) wrapper.vm.newItemType = variableType
  if (link) wrapper.vm.newItemLink = link
  wrapper.vm.valid = true
  await wrapper.vm.saveNewItem()
  return wrapper.emitted('update').at(-1)[0].at(-1)
}

describe.each([
  ['user test', UserTestVariables],
  ['card sorting', SharedVariables],
])('UserVariables (%s)', (_, component) => {
  it('offers a question and the task forms as post-test variable types', () => {
    const wrapper = mountVariables(component, 'post-test')

    expect(wrapper.vm.variableTypes.map((item) => item.value)).toEqual([
      'question',
      'sus',
      'nasa-tlx',
      'tam-1',
      'tam-2',
      'tam-3',
      'post-form',
    ])
  })

  it.each(['nasa-tlx', 'tam-2'])(
    'creates a %s post-test variable without a text field',
    async (variableType) => {
      const wrapper = mountVariables(component, 'post-test')

      const item = await addVariable(wrapper, 'After the study', variableType)

      expect(item).toMatchObject({ type: variableType, textField: false })
      expect(item.postForm).toBeUndefined()
    },
  )

  it('saves the link of a form post-test variable', async () => {
    const wrapper = mountVariables(component, 'post-test')

    const item = await addVariable(
      wrapper,
      'Feedback form',
      'post-form',
      '  https://forms.gle/abc  ',
    )

    expect(item).toMatchObject({
      type: 'post-form',
      postForm: 'https://forms.gle/abc',
      textField: false,
    })
  })

  it('only accepts http or https form links', () => {
    const wrapper = mountVariables(component, 'post-test')
    const check = (value) => wrapper.vm.urlRules.map((rule) => rule(value))

    expect(check('https://forms.gle/abc')).toEqual([true, true])
    expect(check('forms.gle/abc')[1]).toBe('CreateTask.validation.validUrl')
    expect(check('')[0]).toBe('CreateTask.validation.fieldRequired')
  })

  it('creates a SUS post-test variable without a text field', async () => {
    const wrapper = mountVariables(component, 'post-test')

    const item = await addVariable(wrapper, 'About the app', 'sus')

    expect(item).toMatchObject({
      title: 'About the app',
      type: 'sus',
      textField: false,
      selectionField: false,
    })
  })

  it('creates a question post-test variable by default', async () => {
    const wrapper = mountVariables(component, 'post-test')

    const item = await addVariable(wrapper, 'Anything else?')

    expect(item).toMatchObject({ type: 'question', textField: true })
  })

  it('does not add a type to pre-test variables', async () => {
    const wrapper = mountVariables(component, 'pre-test')

    const item = await addVariable(wrapper, 'Age', 'sus')

    expect(item.type).toBeUndefined()
    expect(item.textField).toBe(true)
  })

  it('shows no type label or message for variables without a form type', () => {
    const wrapper = mountVariables(component, 'post-test')

    expect(wrapper.vm.typeLabel('sus')).toBe('CreateTask.selectItems.sus')
    expect(wrapper.vm.typeLabel(undefined)).toBe('')
    expect(wrapper.vm.typeMessage('question')).toBe('')
  })
})
