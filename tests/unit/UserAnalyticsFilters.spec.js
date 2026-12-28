import { nextTick, reactive } from 'vue'
import { shallowMount } from '@vue/test-utils'

const mockStore = reactive({
  state: {
    Tests: {
      Test: {
        testStructure: {
          preTest: [
            {
              title: 'Country',
              selectionField: true,
              selectionFields: ['Brazil', 'Spain'],
            },
            { title: 'Occupation', type: 'text' },
          ],
          userTasks: [{ taskName: 'Task 1' }],
        },
      },
    },
    Answer: { testAnswerDocument: { id: 'answers-1' } },
  },
  getters: {
    test: { answersDocId: 'answers-1' },
    visibleUserAnswers: {
      u1: {
        userDocId: 'u1',
        fullName: 'Ana',
        preTestAnswer: [{ answer: 'Brazil' }, { answer: 'Designer' }],
        tasks: {},
      },
      u2: {
        userDocId: 'u2',
        fullName: 'Luis',
        preTestAnswer: [{ answer: 'Spain' }, { answer: '' }],
        tasks: {},
      },
    },
  },
})

jest.mock('vuex', () => ({ useStore: () => mockStore }))
jest.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
  useRouter: () => ({ replace: jest.fn(() => Promise.resolve()) }),
}))
jest.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }))
jest.mock('@/shared/utils/toast', () => ({
  showError: jest.fn(),
  showSuccess: jest.fn(),
}))
jest.mock(
  '@/ux/UserTest/components/dialogs/SessionAnalyticsDialog.vue',
  () => ({ name: 'SessionAnalyticsDialog', render: () => null }),
)
jest.mock(
  '@/ux/UserTest/components/UnmoderatedTestAnalytics/TaskDetailsModal.vue',
  () => ({ name: 'TaskDetailsModal', render: () => null }),
)

const UserAnalytics =
  require('@/ux/UserTest/components/UnmoderatedTestAnalytics/UserAnalytics.vue').default

const mountView = () =>
  shallowMount(UserAnalytics, {
    global: {
      mocks: { $t: (key) => key },
      stubs: { SessionAnalyticsDialog: true, TaskDetailsModal: true },
    },
  })

const resetButton = (wrapper) =>
  wrapper
    .findAll('v-btn')
    .find((btn) => btn.attributes('prepend-icon') === 'mdi-filter-remove')

describe('UserAnalytics reset filters', () => {
  it('keeps Reset disabled when no filter is applied', () => {
    const wrapper = mountView()
    expect(wrapper.vm.hasActiveFilters).toBe(false)
    expect(resetButton(wrapper).attributes('disabled')).toBe('true')
  })

  it('enables Reset only while a filter actually narrows the list', async () => {
    const wrapper = mountView()

    wrapper.vm.onFilterChange(0, ['Brazil'])
    await nextTick()
    expect(wrapper.vm.tableData).toHaveLength(1)
    expect(wrapper.vm.hasActiveFilters).toBe(true)
    expect(resetButton(wrapper).attributes('disabled')).toBe('false')

    wrapper.vm.onFilterChange(0, [])
    await nextTick()
    expect(wrapper.vm.tableData).toHaveLength(2)
    expect(wrapper.vm.hasActiveFilters).toBe(false)
    expect(resetButton(wrapper).attributes('disabled')).toBe('true')

    wrapper.vm.onFilterChange(0, ['__ALL__'])
    await nextTick()
    expect(wrapper.vm.tableData).toHaveLength(2)
    expect(wrapper.vm.hasActiveFilters).toBe(false)

    wrapper.vm.selectedFilters[1] = 'design'
    await nextTick()
    expect(wrapper.vm.tableData).toHaveLength(1)
    expect(wrapper.vm.hasActiveFilters).toBe(true)

    wrapper.vm.selectedFilters[1] = null
    await nextTick()
    expect(wrapper.vm.tableData).toHaveLength(2)
    expect(wrapper.vm.hasActiveFilters).toBe(false)
    expect(resetButton(wrapper).attributes('disabled')).toBe('true')
  })
})

describe('UserAnalytics selection filters', () => {
  it('keeps configured choices selectable when only one has a response', async () => {
    mockStore.getters.visibleUserAnswers = {
      u1: {
        userDocId: 'u1',
        fullName: 'Ana',
        preTestAnswer: [{ answer: 'Brazil' }, { answer: 'Designer' }],
        tasks: {},
      },
    }

    const wrapper = mountView()

    await nextTick()

    expect(wrapper.vm.filterDefinitions[0]).toMatchObject({
      isCategorical: true,
      items: [
        { title: 'analytics.all', value: '__ALL__' },
        { title: 'Brazil', value: 'Brazil' },
        { title: 'Spain', value: 'Spain' },
      ],
    })

    wrapper.vm.onFilterChange(0, ['Spain'])
    await nextTick()
    expect(wrapper.vm.tableData).toHaveLength(0)

    wrapper.unmount()
  })
})

describe('UserAnalytics task answer preview', () => {
  const previews = () => {
    mockStore.state.Tests.Test.testStructure.userTasks = [
      {
        taskName: 'Paragraph with question',
        taskType: 'text-area',
        postQuestion: 'What did you think?',
      },
      {
        taskName: 'Short answer with question',
        taskType: 'post-test',
        postQuestion: 'Price you saw?',
      },
      { taskName: 'Paragraph only', taskType: 'text-area' },
      {
        taskName: 'Empty paragraph with question',
        taskType: 'text-area',
        postQuestion: 'Anything else?',
      },
      {
        taskName: 'Empty short answer',
        taskType: 'post-test',
        postQuestion: 'Your age?',
      },
    ]
    const session = {
      userDocId: 'u1',
      fullName: 'Ana',
      preTestAnswer: [],
      tasks: {
        0: { taskAnswer: 'The checkout was confusing', postAnswer: '' },
        1: { taskAnswer: '', postAnswer: '$12' },
        2: { taskAnswer: 'Easy to find', postAnswer: '' },
        3: { taskAnswer: '', postAnswer: '' },
        4: { taskAnswer: '', postAnswer: '' },
      },
    }
    mockStore.getters.visibleUserAnswers = { u1: session }

    const wrapper = mountView()
    wrapper.vm.dialogItem = session
    return wrapper.vm.taskSummaryRows.map((row) => row.answerPreview)
  }

  it('shows the paragraph answer when the paragraph task has a question', () => {
    expect(previews()[0]).toBe('The checkout was confusing')
  })

  it('keeps showing the short answer and the plain paragraph answer', () => {
    expect(previews().slice(1, 3)).toEqual(['$12', 'Easy to find'])
  })

  it('shows a dash when the paragraph or short answer is empty', () => {
    expect(previews().slice(3)).toEqual(['-', '-'])
  })
})

describe('UserAnalytics completion override flag', () => {
  it('marks a task as changed after an admin override', () => {
    mockStore.state.Tests.Test.testStructure.userTasks = [{ taskName: 'Task 1' }]
    mockStore.getters.visibleUserAnswers = {
      u1: {
        userDocId: 'u1',
        fullName: 'Ana',
        tasks: {
          0: {
            completed: false,
            attempted: true,
            completedOverridden: true,
            participantCompleted: true,
          },
        },
      },
    }

    const wrapper = mountView()
    expect(wrapper.vm.tableData[0].task_0.completedOverridden).toBe(true)

    wrapper.vm.dialogItem = mockStore.getters.visibleUserAnswers.u1
    expect(wrapper.vm.taskSummaryRows[0].completedOverridden).toBe(true)
    expect(wrapper.vm.taskSummaryRows[0].participantCompleted).toBe(true)
    wrapper.unmount()
  })
})
