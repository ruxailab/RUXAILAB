import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/app/plugins/locales/en.json'
import es from '@/app/plugins/locales/es.json'
import AiTranscriptionSummaryCard from '@/ux/UserTest/components/UnmoderatedTestAnalytics/AiTranscriptionSummaryCard.vue'
import { requestTranscriptionSummary } from '@/app/services/transcription/TranscriptionService'
import { watchTranscriptionSummary } from '@/ai/transcriptions/watchTranscriptionSummary'

jest.mock('@/app/services/transcription/TranscriptionService', () => ({
  requestTranscriptionSummary: jest.fn(),
}))
jest.mock('@/ai/transcriptions/watchTranscriptionSummary', () => ({
  watchTranscriptionSummary: jest.fn(),
}))
jest.mock('@/app/services/jobs/watchStudyJobs', () => ({
  watchStudyJobs: jest.fn(),
}))

const copy = en.analytics.aiSummary
const slot = { template: '<div><slot /></div>' }

const summaryDoc = (overrides = {}) => ({
  scope: 'study',
  userDocId: null,
  overview: 'Most participants struggled to find checkout.',
  findings: [
    {
      category: 'pain_point',
      title: 'Hidden checkout',
      detail: 'Two participants looked for the button.',
      evidence: [
        { userDocId: 'user-a', taskId: '0', quote: 'where is checkout', time: 65 },
        { userDocId: 'user-b', taskId: '2', quote: 'found it', time: null },
      ],
    },
    {
      category: 'unexpected',
      title: 'Other remark',
      detail: 'Something else.',
      evidence: [],
    },
  ],
  limitations: 'Only two participants.',
  model: 'openai/gpt-4.1-mini',
  generatedAt: { seconds: 1000 },
  transcriptionIds: ['tr-1', 'tr-2'],
  ...overrides,
})

const minutesAgo = (minutes) => ({
  seconds: Math.floor(Date.now() / 1000) - minutes * 60,
})

const job = (overrides = {}) => ({
  id: 'job-1',
  jobId: 'job-1',
  type: 'transcriptionSummary',
  answersDocId: 'answers-1',
  userDocId: null,
  status: 'queued',
  updatedAt: minutesAgo(1),
  ...overrides,
})

let emitSummary
let emitError
let unsubscribe

const mountCard = async (props = {}, locale = 'en') => {
  const wrapper = mount(AiTranscriptionSummaryCard, {
    props: {
      answersDocId: 'answers-1',
      studyId: 'study-1',
      userDocId: null,
      jobs: [],
      transcriptionIds: ['tr-1', 'tr-2'],
      participantNames: { 'user-a': 'Ana Costa', 'user-b': 'Ben Lee' },
      taskNames: { 0: 'Checkout' },
      ...props,
    },
    global: {
      plugins: [
        createI18n({ legacy: false, locale, messages: { en, es } }),
      ],
      stubs: {
        'v-card': slot,
        'v-btn': {
          props: ['disabled', 'loading'],
          emits: ['click'],
          template:
            '<button class="generate" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
        },
        'v-alert': {
          props: ['type'],
          template: '<div :class="[\'alert\', `alert-${type}`]"><slot /></div>',
        },
        'v-chip': { template: '<span class="chip"><slot /></span>' },
        'v-skeleton-loader': { template: '<div class="skeleton" />' },
        'v-progress-circular': true,
        'v-icon': true,
      },
    },
  })
  await flushPromises()
  return wrapper
}

const loadSummary = async (wrapper, data = summaryDoc()) => {
  emitSummary(data)
  await flushPromises()
  return wrapper
}

const alertTexts = (wrapper, type) =>
  wrapper.findAll(`.alert-${type}`).map((alert) => alert.text())

beforeEach(() => {
  unsubscribe = jest.fn()
  watchTranscriptionSummary.mockImplementation((_scope, onChange, onError) => {
    emitSummary = onChange
    emitError = onError
    return unsubscribe
  })
  requestTranscriptionSummary.mockResolvedValue({ jobId: 'job-new' })
  jest.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  console.error.mockRestore()
})

describe('AiTranscriptionSummaryCard', () => {
  it('shows a skeleton until the stored summary has loaded', async () => {
    const wrapper = await mountCard()

    expect(watchTranscriptionSummary).toHaveBeenCalledWith(
      { answersDocId: 'answers-1', userDocId: null },
      expect.any(Function),
      expect.any(Function),
    )
    expect(wrapper.find('.skeleton').exists()).toBe(true)

    await loadSummary(wrapper, null)

    expect(wrapper.find('.skeleton').exists()).toBe(false)
    expect(wrapper.text()).toContain(copy.empty)
    expect(wrapper.text()).toContain(copy.scopeStudy)
    expect(wrapper.find('.generate').text()).toBe(copy.generate)
  })

  it('cannot generate before there are transcriptions', async () => {
    const wrapper = await loadSummary(await mountCard({ transcriptionIds: [] }), null)

    expect(wrapper.text()).toContain(copy.noTranscriptions)
    expect(wrapper.find('.generate').attributes('disabled')).toBeDefined()

    await wrapper.find('.generate').trigger('click')
    expect(requestTranscriptionSummary).not.toHaveBeenCalled()
  })

  it('requests a study summary and shows progress until the job settles', async () => {
    const wrapper = await loadSummary(await mountCard(), null)

    await wrapper.find('.generate').trigger('click')
    await flushPromises()

    expect(requestTranscriptionSummary).toHaveBeenCalledWith({
      answersDocId: 'answers-1',
      studyId: 'study-1',
      locale: 'en',
    })
    expect(wrapper.text()).toContain(copy.generating)
    expect(wrapper.find('.generate').exists()).toBe(false)

    await wrapper.setProps({
      jobs: [job({ id: 'job-new', jobId: 'job-new', status: 'done' })],
    })

    expect(wrapper.text()).not.toContain(copy.generating)
    expect(wrapper.find('.generate').exists()).toBe(true)
  })

  it('requests a participant summary for the selected participant', async () => {
    const wrapper = await loadSummary(await mountCard({ userDocId: 'user-a' }), null)

    expect(watchTranscriptionSummary).toHaveBeenCalledWith(
      { answersDocId: 'answers-1', userDocId: 'user-a' },
      expect.any(Function),
      expect.any(Function),
    )
    expect(wrapper.text()).toContain('Ana Costa · all tasks')

    await wrapper.find('.generate').trigger('click')

    expect(requestTranscriptionSummary).toHaveBeenCalledWith({
      answersDocId: 'answers-1',
      studyId: 'study-1',
      userDocId: 'user-a',
      locale: 'en',
    })
  })

  it('shows progress for a pending job in the same scope only', async () => {
    const wrapper = await loadSummary(
      await mountCard({
        jobs: [
          job({ userDocId: 'user-a', status: 'processing' }),
          job({ id: 'job-2', answersDocId: 'answers-2' }),
        ],
      }),
      null,
    )

    expect(wrapper.text()).not.toContain(copy.generating)

    await wrapper.setProps({ jobs: [job({ status: 'processing' })] })

    expect(wrapper.text()).toContain(copy.generating)
    expect(wrapper.find('.generate').exists()).toBe(false)
  })

  it('renders findings with verified quotes and where they were said', async () => {
    const wrapper = await loadSummary(await mountCard({ taskFiltered: true }))
    const text = wrapper.text()

    expect(text).toContain('Most participants struggled to find checkout.')
    expect(wrapper.findAll('.chip').map((chip) => chip.text())).toEqual([
      copy.categories.pain_point,
      copy.categories.other,
    ])
    expect(text).toContain('Hidden checkout')
    expect(text).toContain('“where is checkout”')
    expect(text).toContain('Ana Costa · Checkout · 01:05')
    expect(text).toContain('Ben Lee · Task 3')
    expect(text).toContain('Only two participants.')
    expect(text).toContain('with openai/gpt-4.1-mini')
    expect(text).toContain(copy.coversAllTasks)
    expect(text).toContain(copy.disclaimer)
    expect(wrapper.find('.generate').text()).toBe(copy.regenerate)
  })

  it('leaves the participant name out of quotes in a participant summary', async () => {
    const wrapper = await loadSummary(
      await mountCard({ userDocId: 'user-a' }),
      summaryDoc({ scope: 'participant', userDocId: 'user-a' }),
    )

    expect(wrapper.text()).toContain('Checkout · 01:05')
    expect(wrapper.text()).not.toContain('Ana Costa · Checkout')
    expect(wrapper.text()).not.toContain(copy.coversAllTasks)
  })

  describe('outdated summary', () => {
    it('is flagged when the set of transcriptions changed', async () => {
      const wrapper = await loadSummary(
        await mountCard({ transcriptionIds: ['tr-1', 'tr-2', 'tr-3'] }),
      )

      expect(alertTexts(wrapper, 'warning')).toEqual([copy.stale])
    })

    it('is not flagged when the same transcriptions arrive in another order', async () => {
      const wrapper = await loadSummary(
        await mountCard({ transcriptionIds: ['tr-2', 'tr-1'] }),
      )

      expect(alertTexts(wrapper, 'warning')).toEqual([])
    })

    it('is flagged when a transcription it used was re-run afterwards', async () => {
      const wrapper = await loadSummary(
        await mountCard({
          jobs: [
            job({
              id: 'tr-job',
              type: 'transcription',
              status: 'done',
              transcriptionId: 'tr-2',
              updatedAt: { seconds: 1500 },
            }),
          ],
        }),
      )

      expect(alertTexts(wrapper, 'warning')).toEqual([copy.stale])
    })

    it.each([
      ['finished before the summary', { updatedAt: { seconds: 500 } }],
      ['for a transcription it did not use', { transcriptionId: 'tr-other' }],
      ['that failed', { status: 'failed' }],
    ])('ignores a re-transcription %s', async (_label, overrides) => {
      const wrapper = await loadSummary(
        await mountCard({
          jobs: [
            job({
              id: 'tr-job',
              type: 'transcription',
              status: 'done',
              transcriptionId: 'tr-2',
              updatedAt: { seconds: 1500 },
              ...overrides,
            }),
          ],
        }),
      )

      expect(alertTexts(wrapper, 'warning')).toEqual([])
    })

    it('is flagged when it was written in another language', async () => {
      const wrapper = await loadSummary(
        await mountCard({}, 'es'),
        summaryDoc({ locale: 'en' }),
      )

      expect(alertTexts(wrapper, 'warning')).toEqual([
        es.analytics.aiSummary.staleLanguage,
      ])
    })

    it.each(['es', 'es-ES'])('is not flagged when the UI language is %s too', async (locale) => {
      const wrapper = await loadSummary(
        await mountCard({}, locale),
        summaryDoc({ locale: 'es' }),
      )

      expect(alertTexts(wrapper, 'warning')).toEqual([])
    })

    it('is not flagged while a new summary is being generated', async () => {
      const wrapper = await loadSummary(
        await mountCard({
          transcriptionIds: ['tr-1', 'tr-2', 'tr-3'],
          jobs: [job({ status: 'processing' })],
        }),
      )

      expect(alertTexts(wrapper, 'warning')).toEqual([])
    })
  })

  describe('failures', () => {
    it('shows a failed job that is newer than the summary', async () => {
      const wrapper = await loadSummary(
        await mountCard({ jobs: [job({ status: 'failed' })] }),
      )

      expect(alertTexts(wrapper, 'error')).toEqual([copy.failed])
    })

    it('hides a failure that an older summary does not reflect', async () => {
      const wrapper = await loadSummary(
        await mountCard({
          jobs: [job({ status: 'failed', updatedAt: { seconds: 500 } })],
        }),
      )

      expect(alertTexts(wrapper, 'error')).toEqual([])
    })

    it('shows a failed job when there is no summary yet', async () => {
      const wrapper = await loadSummary(
        await mountCard({ jobs: [job({ status: 'failed' })] }),
        null,
      )

      expect(alertTexts(wrapper, 'error')).toEqual([copy.failed])
    })

    it.each([
      ['noTranscriptions', copy.errors.noTranscriptions],
      ['incompatibleStudy', copy.errors.incompatibleStudy],
      ['permissionDenied', copy.errors.permissionDenied],
      ['modelNotConfigured', copy.errors.modelNotConfigured],
      ['somethingNew', copy.errors.generic],
      [undefined, copy.errors.generic],
    ])('explains the cause %s when requesting a summary', async (reason, message) => {
      requestTranscriptionSummary.mockRejectedValue(
        Object.assign(new Error('request failed'), {
          code: 'functions/failed-precondition',
          ...(reason ? { details: { reason } } : {}),
        }),
      )
      const wrapper = await loadSummary(await mountCard(), null)

      await wrapper.find('.generate').trigger('click')
      await flushPromises()

      expect(alertTexts(wrapper, 'error')).toEqual([message])
      expect(wrapper.text()).not.toContain(copy.generating)
    })

    it('offers a retry when a pending job has stalled', async () => {
      const wrapper = await loadSummary(
        await mountCard({
          jobs: [job({ status: 'queued', updatedAt: minutesAgo(31) })],
        }),
      )

      expect(wrapper.text()).not.toContain(copy.generating)
      expect(alertTexts(wrapper, 'error')).toEqual([copy.failed])
      expect(wrapper.find('.generate').text()).toBe(copy.regenerate)
    })

    it('stops waiting for a requested job that stalls', async () => {
      const wrapper = await loadSummary(await mountCard(), null)

      await wrapper.find('.generate').trigger('click')
      await flushPromises()
      await wrapper.setProps({
        jobs: [
          job({
            id: 'job-new',
            jobId: 'job-new',
            status: 'processing',
            updatedAt: minutesAgo(45),
          }),
        ],
      })

      expect(wrapper.text()).not.toContain(copy.generating)
      expect(wrapper.find('.generate').exists()).toBe(true)
    })

    it('keeps waiting for a pending job without a timestamp yet', async () => {
      const wrapper = await loadSummary(
        await mountCard({ jobs: [job({ updatedAt: null })] }),
        null,
      )

      expect(wrapper.text()).toContain(copy.generating)
    })

    it('shows when the stored summary cannot be loaded', async () => {
      const wrapper = await mountCard()

      emitError(new Error('denied'))
      await flushPromises()

      expect(wrapper.find('.skeleton').exists()).toBe(false)
      expect(alertTexts(wrapper, 'error')).toEqual([copy.loadError])
    })
  })

  it('switches listeners when the scope changes and stops on unmount', async () => {
    const wrapper = await loadSummary(await mountCard())
    const firstUnsubscribe = unsubscribe
    unsubscribe = jest.fn()
    watchTranscriptionSummary.mockImplementation((_scope, onChange, onError) => {
      emitSummary = onChange
      emitError = onError
      return unsubscribe
    })

    await wrapper.setProps({ userDocId: 'user-b' })

    expect(firstUnsubscribe).toHaveBeenCalledTimes(1)
    expect(watchTranscriptionSummary).toHaveBeenLastCalledWith(
      { answersDocId: 'answers-1', userDocId: 'user-b' },
      expect.any(Function),
      expect.any(Function),
    )
    expect(wrapper.find('.skeleton').exists()).toBe(true)

    wrapper.unmount()
    expect(unsubscribe).toHaveBeenCalledTimes(1)
  })
})
