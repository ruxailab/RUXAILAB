import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { useStore } from 'vuex'
import { useI18n } from 'vue-i18n'
import SusAnalytics from '@/ux/UserTest/components/UnmoderatedTestAnalytics/SusAnalytics.vue'

jest.mock('vuex', () => ({
  useStore: jest.fn(),
}))

jest.mock('vue-i18n', () => ({
  useI18n: jest.fn(),
}))

// Odd items (positive) answered 5, even items (negative) answered 1, 1, 1, 2, 3.
// SUS = ((5 - 1) * 5 + (5 - 1) * 3 + (5 - 2) + (5 - 3)) * 2.5 = 92.5
const SUS_ANSWERS = [5, 1, 5, 1, 5, 1, 5, 2, 5, 3]

const mountSusAnalytics = (additionalResponses = {}) => {
  useStore.mockReturnValue({
    getters: {
      visibleUserAnswers: {
        ...additionalResponses,
        participant: {
          fullName: 'Participant One',
          tasks: { 0: { susAnswers: SUS_ANSWERS } },
        },
      },
    },
  })
  useI18n.mockReturnValue({ t: (key) => key, locale: ref('en') })

  return mount(SusAnalytics, {
    global: {
      mocks: { $t: (key) => key },
      stubs: { SusHistogramChart: true, SusRatingChart: true },
    },
  })
}

describe('SusAnalytics response details dialog', () => {
  it('does not include a saved partial questionnaire in dashboard totals', () => {
    const wrapper = mountSusAnalytics({
      partial: {
        fullName: 'Partial response',
        tasks: { 0: { susAnswers: [...Array(9).fill(null), 4] } },
      },
    })

    expect(wrapper.vm.analytics.totalRespondents).toBe(1)
    expect(wrapper.vm.analytics.averageScore).toBe(92.5)
    expect(wrapper.vm.filteredResponses.map(({ name }) => name)).toEqual([
      'Participant One',
    ])
    wrapper.unmount()
  })

  it('shows the response score and its translated rating', async () => {
    const wrapper = mountSusAnalytics()
    const [response] = wrapper.vm.filteredResponses

    expect(response.susScore).toBe(92.5)

    wrapper.vm.openDetailsModal(response)
    await wrapper.vm.$nextTick()

    const dialog = wrapper.findAll('v-dialog')[0]
    const finalScore = dialog.find('.text-h4')
    expect(finalScore.exists()).toBe(true)
    expect(finalScore.text()).toBe('92.50')
    expect(dialog.find('v-chip').text()).toBe('analytics.sus.ratings.excellent')
  })
})

describe('SusAnalytics with several SUS tasks', () => {
  const BEST = [5, 1, 5, 1, 5, 1, 5, 1, 5, 1]
  const WORST = [1, 5, 1, 5, 1, 5, 1, 5, 1, 5]

  const mountWithTasks = (userTasks) => {
    useStore.mockReturnValue({
      getters: {
        test: { testStructure: { userTasks } },
        visibleUserAnswers: {
          participant: {
            fullName: 'Participant One',
            tasks: {
              0: { taskId: 'search', susAnswers: BEST },
              1: { taskId: 'checkout', susAnswers: WORST },
            },
          },
        },
      },
    })
    useI18n.mockReturnValue({ t: (key) => key, locale: ref('en') })

    return mount(SusAnalytics, {
      global: {
        mocks: { $t: (key) => key },
        stubs: { SusHistogramChart: true, SusRatingChart: true },
      },
    })
  }

  const twoSusTasks = [
    { id: 'search', taskName: 'Search', taskType: 'sus' },
    { id: 'checkout', taskName: 'Checkout', taskType: 'sus' },
  ]

  it('shows a task selector and the first task instead of an average', () => {
    const wrapper = mountWithTasks(twoSusTasks)

    expect(wrapper.find('[data-testid="sus-task-selector"]').exists()).toBe(
      true,
    )
    expect(wrapper.vm.taskOptions).toEqual([
      { title: 'Search', value: 0 },
      { title: 'Checkout', value: 1 },
    ])
    expect(wrapper.vm.analytics.averageScore).toBe(100)
    expect(wrapper.vm.analytics.totalRespondents).toBe(1)
  })

  it('shows only the selected task results', async () => {
    const wrapper = mountWithTasks(twoSusTasks)

    wrapper.vm.selectedTaskIndex = 1
    await wrapper.vm.$nextTick()

    expect(wrapper.vm.analytics.averageScore).toBe(0)
    expect(wrapper.vm.filteredResponses).toHaveLength(1)
    expect(wrapper.vm.filteredResponses[0].taskName).toBe('Checkout')
  })

  it('closes an open response dialog when the task changes', async () => {
    const wrapper = mountWithTasks(twoSusTasks)
    wrapper.vm.openDetailsModal(wrapper.vm.filteredResponses[0])

    wrapper.vm.selectedTaskIndex = 1
    await wrapper.vm.$nextTick()

    expect(wrapper.vm.detailsModal).toBe(false)
    expect(wrapper.vm.selectedResponse).toBeNull()
  })

  it('hides the selector when the study has a single SUS task', () => {
    const wrapper = mountWithTasks([
      { id: 'search', taskName: 'Search', taskType: 'sus' },
      { id: 'checkout', taskName: 'Checkout', taskType: 'text-area' },
    ])

    expect(wrapper.find('[data-testid="sus-task-selector"]').exists()).toBe(
      false,
    )
    expect(wrapper.vm.analytics.averageScore).toBe(100)
  })
})
