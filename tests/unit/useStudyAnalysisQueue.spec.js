import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { useStudyAnalysisQueue } from '@/app/services/jobs/useStudyAnalysisQueue'
import { watchStudyJobs } from '@/app/services/jobs/watchStudyJobs'

jest.mock('@/app/services/jobs/watchStudyJobs', () => ({
  watchStudyJobs: jest.fn(),
}))

const mountQueue = () => {
  let emit
  let queue
  watchStudyJobs.mockImplementation((_studyId, onChange) => {
    emit = onChange
    return jest.fn()
  })
  mount(
    defineComponent({
      setup() {
        queue = useStudyAnalysisQueue(() => 'study-1')
        return () => h('div')
      },
    }),
  )
  return { queue, emit: (jobs) => emit(jobs) }
}

describe('useStudyAnalysisQueue', () => {
  it.each(['queued', 'processing'])(
    'reports a %s AI summary as pending',
    (status) => {
      const { queue, emit } = mountQueue()

      emit([{ id: 'job-1', type: 'transcriptionSummary', status }])

      expect(queue.pending.value).toEqual({
        facial: false,
        text: false,
        transcription: false,
        multimodal: false,
        transcriptionSummary: true,
      })
    },
  )

  it.each(['done', 'failed', 'cancelled'])(
    'does not report a %s AI summary as pending',
    (status) => {
      const { queue, emit } = mountQueue()

      emit([
        { id: 'job-1', type: 'transcriptionSummary', status },
        { id: 'job-2', type: 'transcription', status: 'queued' },
      ])

      expect(queue.pending.value.transcriptionSummary).toBe(false)
      expect(queue.pending.value.transcription).toBe(true)
    },
  )
})
