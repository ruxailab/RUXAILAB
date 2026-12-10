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

const addVariable = async (wrapper, title, variableType) => {
  wrapper.vm.showModal()
  wrapper.vm.newItem = title
  if (variableType) wrapper.vm.newItemType = variableType
  wrapper.vm.valid = true
  await wrapper.vm.saveNewItem()
  return wrapper.emitted('update').at(-1)[0].at(-1)
}

describe.each([
  ['user test', UserTestVariables],
  ['card sorting', SharedVariables],
])('UserVariables (%s)', (_, component) => {
  it('offers question and SUS as post-test variable types', () => {
    const wrapper = mountVariables(component, 'post-test')

    expect(wrapper.vm.variableTypes.map((item) => item.value)).toEqual([
      'question',
      'sus',
    ])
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
})
