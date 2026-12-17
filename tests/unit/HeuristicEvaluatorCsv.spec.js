import { shallowMount } from '@vue/test-utils'
import HeuristicsTestAnswer from '@/ux/Heuristic/components/HeuristicsTestAnswer.vue'
import EvaluatorsAndGraphicsCard from '@/ux/Heuristic/components/statistics/EvaluatorsAndGraphicsCard.vue'
import {
  statistics,
  calcFinalResult,
  finalResult,
} from '@/ux/Heuristic/utils/statistics'

const mockCustomTable = {
  header: [
    { title: 'Evaluator', value: 'evaluator' },
    { title: 'Usability Percentage', value: 'result' },
    { title: 'Last Update', value: 'lastUpdate' },
  ],
  items: [{ evaluator: 'Ev1', result: 0, lastUpdate: 'Dec 1, 2026, 10:00 AM' }],
}
const mockStudy = {
  id: 'csv-example',
  testStructure: [{ id: 1, title: 'H1' }],
  testOptions: [],
  trackTime: true,
}
const mockAnswerDocument = {
  heuristicAnswers: {
    reviewer: {
      userDocId: 'reviewer-a',
      submitted: true,
      lastUpdate: '2026-12-01T10:00:00Z',
      heuristicQuestions: [
        {
          timeSpent: '02:30',
          heuristicQuestions: [
            { heuristicAnswer: { frequency: 2, severity: 3 } },
          ],
        },
      ],
    },
  },
}

jest.mock('vue-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  useRoute: () => ({ query: {}, params: {} }),
}))

jest.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key) =>
      ({
        'HeuristicsTestView.answer.frequency': 'Frequency',
        'HeuristicsTestView.answer.severity': 'Severity',
        'HeuristicsTestAnswer.titles.totalTime': 'Total Time',
        'HeuristicsTestAnswer.titles.lastUpdate': 'Last Update',
        'common.comments': 'Comments',
        'common.images': 'Images',
      })[key] ?? key,
  }),
}))

jest.mock('vuex', () => ({
  useStore: () => ({
    state: {
      Answer: { evaluatorStatistics: mockCustomTable },
      Tests: { Test: { testWeights: [] }, scoresPercentage: [] },
    },
    getters: { test: mockStudy, testAnswerDocument: mockAnswerDocument },
    dispatch: jest.fn(),
  }),
}))

jest.mock('axios', () => ({ post: jest.fn() }))

jest.mock('@/ux/Heuristic/utils/statistics', () => ({
  statistics: jest.fn(),
  finalResult: jest.fn(),
  calcFinalResult: jest.fn(),
  standardDeviation: jest.fn(),
  formatTimeSpentFromMs: jest.fn(),
  buildHeuristicTestBundlePayload: jest.fn(),
  downloadHeuristicTestBundlePayload: jest.fn(),
}))

async function downloadEvaluatorCsv() {
  const wrapper = shallowMount(HeuristicsTestAnswer, {
    global: {
      mocks: { $t: (key) => key },
      stubs: {
        ShowInfo: {
          template: '<div><slot name="top" /><slot name="content" /></div>',
        },
        EvaluatorsAndGraphicsCard: false,
        'v-btn': {
          emits: ['click'],
          template:
            '<button type="button" @click="$emit(\'click\')"><slot /></button>',
        },
      },
    },
  })
  let download
  const click = jest
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(function captureDownload() {
      download = { href: this.href, name: this.download }
    })

  try {
    await wrapper.findAll('v-tab')[1].trigger('click')
    const card = wrapper.getComponent(EvaluatorsAndGraphicsCard)
    const button = card.get('button')
    expect(button.text()).toContain('Export as CSV')
    await button.trigger('click')
    expect(download?.name).toBe('evaluatorStatistics.csv')

    const url = new URL(download.href)
    const csvData = url.pathname.slice(url.pathname.indexOf(',') + 1)
    return {
      isTraditional: card.props('isTraditional'),
      lines: decodeURIComponent(csvData).split('\n'),
    }
  } finally {
    click.mockRestore()
    wrapper.unmount()
  }
}

describe('heuristic evaluator CSV export', () => {
  beforeEach(() => {
    statistics.mockReturnValue([])
    calcFinalResult.mockReturnValue({})
    finalResult.mockReturnValue({})
  })

  it('keeps the custom column titles, zero scores, and comma-containing dates', async () => {
    mockStudy.testOptions = [
      { text: 'Yes', value: 1 },
      { text: 'No', value: 0 },
    ]
    const { isTraditional, lines } = await downloadEvaluatorCsv()

    expect(isTraditional).toBe(false)
    expect(lines).toEqual([
      'Evaluator,Usability Percentage,Last Update',
      'Ev1,0,"Dec 1, 2026, 10:00 AM"',
    ])
  })

  it('exports the frequency and severity columns for Traditional studies', async () => {
    mockStudy.testOptions = []
    const { isTraditional, lines } = await downloadEvaluatorCsv()

    expect(isTraditional).toBe(true)
    expect(lines[0]).toBe(
      'Evaluator,Frequency,Severity,Total Time,Comments,Images,Last Update',
    )
    expect(lines[1]).toMatch(/^reviewer-a,2\.00,3\.00,02:30,0,0,/)
  })
})
