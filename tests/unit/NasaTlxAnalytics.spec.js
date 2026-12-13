import { mount } from '@vue/test-utils'
import { useStore } from 'vuex'
import NasaTlxAnalytics from '@/ux/UserTest/components/UnmoderatedTestAnalytics/NasaTlxAnalytics.vue'

jest.mock('vuex', () => ({
  useStore: jest.fn(),
}))

jest.mock('chart.js', () => ({
  Chart: Object.assign(jest.fn(), { register: jest.fn() }),
  RadialLinearScale: {},
  PointElement: {},
  LineElement: {},
  Filler: {},
  Tooltip: {},
  Legend: {},
  RadarController: {},
}))

// On the NASA-TLX form, Performance goes from "Good" (0) to "Poor" (100),
// like every other dimension where a higher score means a worse result.
const answers = (performance) => ({
  mentalDemand: 50,
  physicalDemand: 50,
  temporalDemand: 50,
  performance,
  effort: 50,
  frustration: 50,
})

const DataTableStub = {
  props: ['items'],
  template: `
    <div>
      <div v-for="item in items" :key="item.name" class="row">
        <slot name="item.performance" :item="item" />
      </div>
    </div>
  `,
}

const mountNasaTlxAnalytics = (performance) => {
  useStore.mockReturnValue({
    getters: {
      test: {
        testStructure: {
          userTasks: [
            { id: 'tlx', taskName: 'Workload', taskType: 'nasa-tlx' },
          ],
        },
      },
      visibleUserAnswers: {
        participant: {
          fullName: 'Participant',
          tasks: [{ taskId: 'tlx', nasaTlxAnswers: answers(performance) }],
        },
      },
    },
  })

  return mount(NasaTlxAnalytics, {
    global: {
      mocks: { $t: (key) => key },
      stubs: { 'v-data-table': DataTableStub },
    },
  })
}

const performanceColors = [
  [0, 'success'],
  [35, 'success'],
  [40, 'info'],
  [55, 'info'],
  [60, 'warning'],
  [75, 'warning'],
  [80, 'error'],
  [100, 'error'],
]

describe('NasaTlxAnalytics performance colour', () => {
  it.each(performanceColors)(
    'renders performance %i with colour %s in the table',
    async (performance, color) => {
      const wrapper = mountNasaTlxAnalytics(performance)
      await wrapper.vm.$nextTick()

      const chip = wrapper.find('.row v-chip')
      expect(chip.text()).toBe(String(performance))
      expect(chip.attributes('color')).toBe(color)
      wrapper.unmount()
    },
  )

  it.each(performanceColors)(
    'renders performance %i with colour %s in the response details',
    async (performance, color) => {
      const wrapper = mountNasaTlxAnalytics(performance)
      await wrapper.vm.$nextTick()

      wrapper.vm.openDetailsModal(wrapper.vm.analytics.responses[0])
      await wrapper.vm.$nextTick()

      const performanceDetail = wrapper
        .findAll('.dimension-detail')
        .find((detail) => detail.text().includes('Performance'))
      const chip = performanceDetail.find('v-chip')
      expect(chip.text()).toBe(String(performance))
      expect(chip.attributes('color')).toBe(color)
      wrapper.unmount()
    },
  )
})
