import { nextTick, reactive } from 'vue'
import { shallowMount } from '@vue/test-utils'

const mockStore = {
  getters: reactive({
    test: {
      testStructure: {
        userTasks: [{ taskType: 'tam-3' }],
      },
    },
    visibleUserAnswers: {},
  }),
}

jest.mock('vuex', () => ({
  useStore: () => mockStore,
}))
jest.mock('vue-chartjs', () => ({
  Scatter: { template: '<div />' },
}))

const TamAnalytics =
  require('@/ux/UserTest/components/UnmoderatedTestAnalytics/TamAnalytics.vue').default
const {
  calculateTAMScore,
  getTAMAcceptanceLevel,
} = require('@/ux/UserTest/utils/tamCalculator')

describe('TamAnalytics', () => {
  beforeEach(() => {
    mockStore.getters.visibleUserAnswers = {}
  })

  it('excludes all-null TAM tasks but keeps sparse numeric answers', async () => {
    mockStore.getters.visibleUserAnswers = {
      participant: {
        tasks: [
          {
            tamAnswers: {
              perceivedEnjoyment: [null, null, null],
            },
          },
        ],
      },
    }
    const wrapper = shallowMount(TamAnalytics)
    expect(wrapper.vm.tamData).toEqual([])

    mockStore.getters.visibleUserAnswers = {
      participant: {
        tasks: [
          {
            tamAnswers: {
              perceivedEnjoyment: [null, null, 5],
            },
          },
        ],
      },
    }
    await nextTick()
    expect(wrapper.vm.tamData).toHaveLength(1)

    wrapper.vm.selectedResponse = {
      tamAnswers: {
        perceivedEnjoyment: [null, null, 5],
        actualSystemUse: [0, 0],
      },
    }
    const enjoyment = wrapper.vm.getConstructAnswers('tam3_enj')
    expect(enjoyment).toEqual([
      {
        question: 'Using the technology is entertaining',
        answer: 5,
      },
    ])
    expect(wrapper.vm.getConstructAnswers('tam1_use')).toEqual([
      { answer: 'Less than once a month' },
      { answer: '0 hours' },
    ])
    wrapper.unmount()
  })


  it('scores sparse and null-padded TAM answers identically', () => {
    const sparse = { perceivedEnjoyment: [,, 5] }
    const padded = { perceivedEnjoyment: [null, null, 5] }

    expect(calculateTAMScore(sparse, 'tam-3')).toEqual(
      calculateTAMScore(padded, 'tam-3'),
    )
  })

  it('detects configured TAM versions from userTasks even with no answers and scales TAM-3 to 5.0', () => {
    mockStore.getters.test = {
      testStructure: {
        userTasks: [{ taskType: 'tam-3' }],
      },
    }
    mockStore.getters.visibleUserAnswers = {}

    const wrapper = shallowMount(TamAnalytics)
    expect(wrapper.vm.availableVersions).toEqual(['tam3'])
    expect(wrapper.vm.selectedVersion).toBe('tam3')
    expect(wrapper.vm.maxScale).toBe(5)
    expect(wrapper.text()).toContain('out of 5.0')
    wrapper.unmount()
  })

  it('switches selectedVersion and updates filteredResponses when filterVersion changes', async () => {
    mockStore.getters.test = {
      testStructure: {
        userTasks: [{ taskType: 'tam-1' }, { taskType: 'tam-3' }],
      },
    }
    mockStore.getters.visibleUserAnswers = {
      participant1: {
        fullName: 'Alice',
        tasks: [
          { tamAnswers: { perceivedUsefulness: [7, 7] } },
          { tamAnswers: { perceivedUsefulness: [5, 5] } },
        ],
      },
    }

    const wrapper = shallowMount(TamAnalytics)
    expect(wrapper.vm.availableVersions).toEqual(['tam1', 'tam3'])

    wrapper.vm.filterVersion = 'tam1'
    await nextTick()
    expect(wrapper.vm.selectedVersion).toBe('tam1')
    expect(wrapper.vm.maxScale).toBe(7)
    expect(wrapper.vm.filteredResponses).toHaveLength(1)
    expect(wrapper.vm.filteredResponses[0].taskType).toBe('tam-1')

    wrapper.vm.filterVersion = 'tam3'
    await nextTick()
    expect(wrapper.vm.selectedVersion).toBe('tam3')
    expect(wrapper.vm.maxScale).toBe(5)
    expect(wrapper.vm.filteredResponses).toHaveLength(1)
    expect(wrapper.vm.filteredResponses[0].taskType).toBe('tam-3')
    wrapper.unmount()
  })

  it('exports getTAMAcceptanceLevel and returns expected acceptance labels', () => {
    expect(getTAMAcceptanceLevel(85)).toBe('Very High')
    expect(getTAMAcceptanceLevel(65)).toBe('High')
    expect(getTAMAcceptanceLevel(45)).toBe('Moderate')
    expect(getTAMAcceptanceLevel(25)).toBe('Low')
    expect(getTAMAcceptanceLevel(10)).toBe('Very Low')
  })
})
