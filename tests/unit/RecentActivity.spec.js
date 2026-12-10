import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import RecentActivity from '@/ux/Heuristic/components/manager/RecentActivity.vue'
import en from '@/app/plugins/locales/en.json'

const mockPush = jest.fn()

jest.mock('vue-router', () => ({
  ...jest.requireActual('vue-router'),
  useRouter: () => ({ push: mockPush }),
}))

const DAY_MS = 24 * 60 * 60 * 1000
const daysAgo = (days) => Date.now() - days * DAY_MS

const evaluator = (id, updateDate) => ({
  userDocId: id,
  email: `${id}@example.com`,
  accepted: true,
  progress: 50,
  updateDate,
})

const mountCard = (cooperators) =>
  mount(RecentActivity, {
    props: {
      test: { id: 'study-1', creationDate: daysAgo(60), cooperators },
    },
    global: {
      plugins: [createI18n({ legacy: false, locale: 'en', messages: { en } })],
      stubs: {
        'v-card': { template: '<div><slot /></div>' },
        'v-card-title': { template: '<div><slot /></div>' },
        'v-icon': true,
      },
    },
  })

const countText = (wrapper) => wrapper.find('.metric-value').text()
const change = (wrapper) => wrapper.find('.metric-change')

describe('RecentActivity', () => {
  it('counts only the activity of the last 7 days', () => {
    const wrapper = mountCard([
      evaluator('recent', daysAgo(2)),
      evaluator('old', daysAgo(30)),
      evaluator('older', daysAgo(45)),
    ])

    expect(countText(wrapper)).toBe('1')
  })

  it('counts every activity of the last 7 days, not only the latest 10', () => {
    const cooperators = Array.from({ length: 12 }, (_, i) =>
      evaluator(`evaluator-${i}`, daysAgo(1)),
    )

    expect(countText(mountCard(cooperators))).toBe('12')
  })

  it('compares the last 7 days with the 7 days before them', () => {
    const more = mountCard([
      evaluator('a', daysAgo(1)),
      evaluator('b', daysAgo(3)),
      evaluator('c', daysAgo(10)),
    ])
    expect(change(more).text()).toBe('+100%')
    expect(change(more).classes()).toContain('text-success')

    const fewer = mountCard([
      evaluator('a', daysAgo(1)),
      evaluator('b', daysAgo(9)),
      evaluator('c', daysAgo(12)),
    ])
    expect(change(fewer).text()).toBe('-50%')
    expect(change(fewer).classes()).toContain('text-error')
  })

  it('shows no change when there was no activity the week before', () => {
    const wrapper = mountCard([evaluator('recent', daysAgo(2))])

    expect(countText(wrapper)).toBe('1')
    expect(change(wrapper).exists()).toBe(false)
    expect(wrapper.text()).not.toContain('%')
  })

  it('still shows when the last activity happened', () => {
    const wrapper = mountCard([evaluator('old', daysAgo(30))])

    expect(countText(wrapper)).toBe('0')
    expect(wrapper.find('.info-value').text()).toBe('about 1 month ago')
  })

  it("opens the study's logs from the card title", async () => {
    const wrapper = mountCard([])

    await wrapper.find('.clickable-header').trigger('click')

    expect(mockPush).toHaveBeenCalledWith('/heuristic/logs/study-1')
  })
})
