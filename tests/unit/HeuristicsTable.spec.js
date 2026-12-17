import {
  defineComponent,
  inject,
  onBeforeUnmount,
  onMounted,
  provide,
} from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createStore } from 'vuex'
import { createI18n } from 'vue-i18n'
import HeuristicsTable from '@/ux/Heuristic/components/HeuristicsTable.vue'
import HeuristicModule from '@/ux/Heuristic/store/Heuristic'
import en from '@/app/plugins/locales/en.json'

jest.mock('@/shared/utils/toast', () => ({
  showError: jest.fn(),
  showWarning: jest.fn(),
  showSuccess: jest.fn(),
}))

const FORM_KEY = Symbol('vFormStub')

const VDialogStub = {
  props: ['modelValue'],
  template: '<div v-if="modelValue" class="v-dialog-stub"><slot /></div>',
}

const VFormStub = defineComponent({
  name: 'VFormStub',
  emits: ['keyup', 'submit'],
  setup(_, { expose }) {
    const fields = new Set()

    provide(FORM_KEY, {
      register: (field) => fields.add(field),
      unregister: (field) => fields.delete(field),
    })

    // Mirror Vuetify 3's async form validation API: returns a Promise<{ valid, errors }>
    const validate = async () => {
      const errors = []
      for (const field of fields) {
        for (const rule of field.getRules()) {
          const result = rule(field.getValue())
          if (result !== true) {
            errors.push({ id: field.id, errorMessages: [result] })
          }
        }
      }
      return { valid: errors.length === 0, errors }
    }

    const reset = () => {
      for (const field of fields) {
        field.reset()
      }
    }

    const resetValidation = () => {}

    expose({ validate, reset, resetValidation })
    return {}
  },
  template:
    '<form v-bind="$attrs" @submit.prevent="$emit(\'submit\', $event)"><slot /></form>',
})

const createInputStub = (tag) =>
  defineComponent({
    name: `VInputStub_${tag}`,
    props: {
      modelValue: { type: [String, Number], default: '' },
      rules: { type: Array, default: () => [] },
      label: { type: String, default: '' },
    },
    emits: ['update:modelValue'],
    setup(props, { emit }) {
      const form = inject(FORM_KEY, null)
      const field = {
        id: props.label || tag,
        getValue: () => props.modelValue,
        getRules: () => props.rules || [],
        reset: () => emit('update:modelValue', null),
      }
      onMounted(() => form?.register(field))
      onBeforeUnmount(() => form?.unregister(field))
    },
    template:
      tag === 'textarea'
        ? '<textarea :aria-label="label" :value="modelValue ?? \'\'" @input="$emit(\'update:modelValue\', $event.target.value)" />'
        : '<input :aria-label="label" :value="modelValue ?? \'\'" @input="$emit(\'update:modelValue\', $event.target.value)" />',
  })

const passThrough = {
  template: '<div v-bind="$attrs"><slot /></div>',
}

const i18n = createI18n({
  legacy: false,
  locale: 'en',
  missingWarn: false,
  fallbackWarn: false,
  messages: { en },
})

const buildInitialHeuristics = () => [
  {
    id: 0,
    title: 'Visibility of system status',
    description: 'Keep users informed',
    total: 1,
    questions: [
      {
        id: 0,
        title: 'Does the system show what it is doing?',
        descriptions: [],
        comparison: [],
      },
    ],
  },
]

const buildStore = (initialHeuristics = buildInitialHeuristics()) => {
  const study = {
    id: 'study-1',
    testType: 'HEURISTIC',
    testStructure: initialHeuristics,
    testWeights: {},
  }
  const setHeuristicsSpy = jest.fn(({ commit }, payload) => {
    commit('SET_HEURISTICS', payload)
  })

  const store = createStore({
    modules: {
      Heuristic: {
        ...HeuristicModule,
        state: () => ({
          ...HeuristicModule.state,
          heuristics: initialHeuristics,
          heuristicsStudyId: 'study-1',
          heuristicsStudyInitialized: true,
        }),
        actions: {
          setHeuristics: setHeuristicsSpy,
        },
      },
    },
    getters: {
      test: () => study,
      testAnswerDocument: () => ({ heuristicAnswers: {} }),
    },
  })

  return { store, setHeuristicsSpy }
}

const mountTable = async (initialHeuristics = buildInitialHeuristics()) => {
  const { store, setHeuristicsSpy } = buildStore(initialHeuristics)
  const wrapper = mount(HeuristicsTable, {
    global: {
      plugins: [store, i18n],
      stubs: {
        'v-dialog': VDialogStub,
        'v-form': VFormStub,
        'v-text-field': createInputStub('input'),
        'v-textarea': createInputStub('textarea'),
        'v-btn': {
          props: ['disabled', 'icon'],
          template:
            '<button :disabled="disabled" :data-icon="icon" v-bind="$attrs"><slot /></button>',
        },
        'v-card': passThrough,
        'v-card-title': passThrough,
        'v-card-text': passThrough,
        'v-card-actions': passThrough,
        'v-row': passThrough,
        'v-col': passThrough,
        'v-spacer': passThrough,
        'v-divider': true,
        'v-expand-transition': passThrough,
        'v-chip': { template: '<span><slot /></span>' },
        'v-tooltip': { template: '<span><slot /></span>' },
        'v-icon': { template: '<i><slot /></i>' },
        'v-alert': passThrough,
        'v-select': true,
        'v-data-table': true,
        AddDescBtn: true,
      },
    },
  })
  await flushPromises()
  return { wrapper, store, setHeuristicsSpy }
}

const findButtonByText = (wrapper, label) =>
  wrapper.findAll('button').find((btn) => btn.text().trim() === label)

describe('HeuristicsTable async form validation', () => {
  it('blocks creating a heuristic when title is empty or whitespace-only', async () => {
    const { wrapper, setHeuristicsSpy } = await mountTable()

    await findButtonByText(wrapper, 'Add new heuristic').trigger('click')
    await flushPromises()

    const dialog = wrapper.find('.v-dialog-stub')
    expect(dialog.exists()).toBe(true)

    // Empty title
    await findButtonByText(dialog, 'Add').trigger('click')
    await flushPromises()
    expect(setHeuristicsSpy).not.toHaveBeenCalled()
    expect(wrapper.emitted('change')).toBeUndefined()
    expect(wrapper.find('.v-dialog-stub').exists()).toBe(true)

    // Whitespace-only title
    await dialog
      .find('input[aria-label="Title your heuristic"]')
      .setValue('   ')
    await findButtonByText(dialog, 'Add').trigger('click')
    await flushPromises()
    expect(setHeuristicsSpy).not.toHaveBeenCalled()
    expect(wrapper.emitted('change')).toBeUndefined()
    expect(wrapper.find('.v-dialog-stub').exists()).toBe(true)
  })

  it('creates a heuristic when valid and handles null optional fields after form.reset()', async () => {
    const { wrapper, store, setHeuristicsSpy } = await mountTable()

    // Open and cancel once so dialog watch triggers form.reset() (null fields)
    await findButtonByText(wrapper, 'Add new heuristic').trigger('click')
    await flushPromises()
    await findButtonByText(wrapper.find('.v-dialog-stub'), 'Cancel').trigger(
      'click',
    )
    await flushPromises()

    // Re-open (dialog watch calls form.reset() again) and submit valid title only
    await findButtonByText(wrapper, 'Add new heuristic').trigger('click')
    await flushPromises()
    const dialog = wrapper.find('.v-dialog-stub')
    await dialog
      .find('input[aria-label="Title your heuristic"]')
      .setValue('  Error prevention  ')
    await findButtonByText(dialog, 'Add').trigger('click')
    await flushPromises()

    expect(setHeuristicsSpy).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('change')).toHaveLength(1)
    expect(wrapper.find('.v-dialog-stub').exists()).toBe(false)
    expect(store.getters.heuristics).toHaveLength(2)
    expect(store.getters.heuristics[1].title).toBe('Error prevention')
    expect(store.getters.heuristics[1].questions).toEqual([])
  })

  it('blocks adding an empty or whitespace-only question and allows valid submission', async () => {
    const { wrapper, store, setHeuristicsSpy } = await mountTable()

    const addQuestionBtn = wrapper.find('button[data-icon="mdi-plus"]')
    await addQuestionBtn.trigger('click')
    await flushPromises()

    const dialog = wrapper.find('.v-dialog-stub')
    expect(dialog.exists()).toBe(true)

    // Empty question title
    await findButtonByText(dialog, 'Add').trigger('click')
    await flushPromises()
    expect(setHeuristicsSpy).not.toHaveBeenCalled()
    expect(wrapper.emitted('change')).toBeUndefined()
    expect(wrapper.find('.v-dialog-stub').exists()).toBe(true)

    // Whitespace-only question title
    await dialog.find('input[aria-label="Title new question"]').setValue('   ')
    await findButtonByText(dialog, 'Add').trigger('click')
    await flushPromises()
    expect(setHeuristicsSpy).not.toHaveBeenCalled()
    expect(wrapper.emitted('change')).toBeUndefined()
    expect(wrapper.find('.v-dialog-stub').exists()).toBe(true)

    // Valid question title
    await dialog
      .find('input[aria-label="Title new question"]')
      .setValue('  Is feedback timely?  ')
    await findButtonByText(dialog, 'Add').trigger('click')
    await flushPromises()

    expect(setHeuristicsSpy).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('change')).toHaveLength(1)
    expect(wrapper.find('.v-dialog-stub').exists()).toBe(false)
    expect(store.getters.heuristics[0].questions).toHaveLength(2)
    expect(store.getters.heuristics[0].questions[1].title).toBe(
      'Is feedback timely?',
    )
  })

  it('blocks blank heuristic edits without wedging submission and saves valid edits', async () => {
    const { wrapper, store, setHeuristicsSpy } = await mountTable()

    const editHeuristicBtn = wrapper.find('button[data-icon="mdi-pencil"]')
    await editHeuristicBtn.trigger('click')
    await flushPromises()

    const dialog = wrapper.find('.v-dialog-stub')
    const input = dialog.find('input[aria-label="Title Heuristic"]')

    await input.setValue('')
    await findButtonByText(dialog, 'Ok').trigger('click')
    await flushPromises()

    expect(setHeuristicsSpy).not.toHaveBeenCalled()
    expect(wrapper.emitted('change')).toBeUndefined()
    expect(wrapper.find('.v-dialog-stub').exists()).toBe(true)
    expect(store.getters.heuristics[0].title).toBe(
      'Visibility of system status',
    )

    // Retry with valid title (verifies isProcessing is reset after failed validation)
    await input.setValue('  Updated Heuristic  ')
    await findButtonByText(dialog, 'Ok').trigger('click')
    await flushPromises()

    expect(setHeuristicsSpy).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('change')).toHaveLength(1)
    expect(wrapper.find('.v-dialog-stub').exists()).toBe(false)
    expect(store.getters.heuristics[0].title).toBe('Updated Heuristic')
  })

  it('blocks blank question edits and saves valid question edits', async () => {
    const { wrapper, store, setHeuristicsSpy } = await mountTable()

    // Expand heuristic 0 so its question cards render
    await wrapper.find('.toggle-btn').trigger('click')
    await flushPromises()

    const questionEditBtn = wrapper
      .find('.question-actions')
      .find('button[data-icon="mdi-pencil"]')
    await questionEditBtn.trigger('click')
    await flushPromises()

    const dialog = wrapper.find('.v-dialog-stub')
    const input = dialog.find('input[aria-label="Title Question"]')

    expect(dialog.text()).not.toContain(
      en.HeuristicsTable.errors.failedToLoadEditForm,
    )

    await input.setValue('   ')
    await findButtonByText(dialog, 'Ok').trigger('click')
    await flushPromises()

    expect(setHeuristicsSpy).not.toHaveBeenCalled()
    expect(wrapper.emitted('change')).toBeUndefined()
    expect(wrapper.find('.v-dialog-stub').exists()).toBe(true)
    expect(store.getters.heuristics[0].questions[0].title).toBe(
      'Does the system show what it is doing?',
    )

    await input.setValue('  Updated Question  ')
    await findButtonByText(dialog, 'Ok').trigger('click')
    await flushPromises()

    expect(setHeuristicsSpy).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('change')).toHaveLength(1)
    expect(wrapper.find('.v-dialog-stub').exists()).toBe(false)
    expect(store.getters.heuristics[0].questions[0].title).toBe(
      'Updated Question',
    )
  })
})

const buildMultipleHeuristics = () => [
  {
    id: 0,
    title: 'Visibility of system status',
    description: 'Keep users informed',
    total: 1,
    questions: [
      {
        id: 0,
        title: 'Does the system show what it is doing?',
        descriptions: [],
        comparison: [],
      },
    ],
  },
  {
    id: 1,
    title: 'Match between system and the real world',
    description: 'Use familiar language',
    total: 2,
    questions: [
      {
        id: 0,
        title: 'Speak the users language',
        descriptions: [],
        comparison: [],
      },
      {
        id: 1,
        title: 'Follow real-world conventions',
        descriptions: [],
        comparison: [],
      },
    ],
  },
  {
    id: 2,
    title: 'Error prevention',
    description: 'Eliminate error-prone conditions',
    total: 2,
    questions: [
      {
        id: 0,
        title: 'Prevent mistakes',
        descriptions: [],
        comparison: [],
      },
      {
        id: 1,
        title: 'Confirm destructive actions',
        descriptions: [],
        comparison: [],
      },
    ],
  },
]

describe('HeuristicsTable filtered search actions', () => {
  it('deletes the matching heuristic rather than heuristics[0] when filtered', async () => {
    const { wrapper, store } = await mountTable(buildMultipleHeuristics())

    await wrapper
      .find('input[aria-label="Search heuristics..."]')
      .setValue('Error prevention')
    await flushPromises()

    expect(wrapper.findAll('.heuristic-card')).toHaveLength(1)

    await wrapper
      .find('.heuristic-actions button[data-icon="mdi-delete"]')
      .trigger('click')
    await flushPromises()

    const dialog = wrapper.find('.v-dialog-stub')
    expect(dialog.text()).toContain('Error prevention')
    expect(dialog.text()).not.toContain('Visibility of system status')

    await findButtonByText(dialog, 'Ok').trigger('click')
    await flushPromises()

    expect(store.getters.heuristics.map((h) => h.title)).toEqual([
      'Visibility of system status',
      'Match between system and the real world',
    ])
    expect(wrapper.emitted('change')).toHaveLength(1)
  })

  it('adds a question to the matching heuristic when filtered', async () => {
    const { wrapper, store } = await mountTable(buildMultipleHeuristics())

    await wrapper
      .find('input[aria-label="Search heuristics..."]')
      .setValue('Error prevention')
    await flushPromises()

    await wrapper
      .find('.heuristic-actions button[data-icon="mdi-plus"]')
      .trigger('click')
    await flushPromises()

    const dialog = wrapper.find('.v-dialog-stub')
    await dialog
      .find('input[aria-label="Title new question"]')
      .setValue('Show clear confirmation')
    await findButtonByText(dialog, 'Add').trigger('click')
    await flushPromises()

    expect(store.getters.heuristics[0].questions).toHaveLength(1)
    expect(store.getters.heuristics[2].questions).toHaveLength(3)
    expect(store.getters.heuristics[2].questions[2].title).toBe(
      'Show clear confirmation',
    )
  })

  it('expands, edits, and deletes questions on the matching heuristic when filtered', async () => {
    const { wrapper, store } = await mountTable(buildMultipleHeuristics())

    await wrapper
      .find('input[aria-label="Search heuristics..."]')
      .setValue('Error prevention')
    await flushPromises()

    await wrapper.find('.toggle-btn').trigger('click')
    await flushPromises()

    expect(wrapper.find('.questions-list').text()).toContain('Prevent mistakes')

    // Delete first question on the filtered heuristic
    await wrapper
      .find('.question-actions button[data-icon="mdi-delete"]')
      .trigger('click')
    await flushPromises()

    let dialog = wrapper.find('.v-dialog-stub')
    expect(dialog.text()).toContain('Prevent mistakes')
    await findButtonByText(dialog, 'Ok').trigger('click')
    await flushPromises()

    expect(store.getters.heuristics[0].questions).toHaveLength(1)
    expect(store.getters.heuristics[2].questions.map((q) => q.title)).toEqual([
      'Confirm destructive actions',
    ])

    // Edit remaining question on the filtered heuristic
    await wrapper
      .find('.question-actions button[data-icon="mdi-pencil"]')
      .trigger('click')
    await flushPromises()

    dialog = wrapper.find('.v-dialog-stub')
    await dialog
      .find('input[aria-label="Title Question"]')
      .setValue('Updated prevention question')
    await findButtonByText(dialog, 'Ok').trigger('click')
    await flushPromises()

    expect(store.getters.heuristics[0].questions[0].title).toBe(
      'Does the system show what it is doing?',
    )
    expect(store.getters.heuristics[2].questions[0].title).toBe(
      'Updated prevention question',
    )
  })

  it('disables reordering while search is active and reorders correctly when cleared', async () => {
    const { wrapper, store } = await mountTable(buildMultipleHeuristics())

    const searchInput = wrapper.find('input[aria-label="Search heuristics..."]')
    await searchInput.setValue('Error')
    await flushPromises()

    expect(
      wrapper
        .find('.heuristic-actions button[data-icon="mdi-arrow-up"]')
        .attributes('disabled'),
    ).toBeDefined()
    expect(
      wrapper
        .find('.heuristic-actions button[data-icon="mdi-arrow-down"]')
        .attributes('disabled'),
    ).toBeDefined()

    await searchInput.setValue('')
    await flushPromises()

    const cards = wrapper.findAll('.heuristic-card')
    await cards[1]
      .find('.heuristic-actions button[data-icon="mdi-arrow-up"]')
      .trigger('click')
    await flushPromises()

    expect(store.getters.heuristics.map((h) => h.title)).toEqual([
      'Match between system and the real world',
      'Visibility of system status',
      'Error prevention',
    ])
  })
})
