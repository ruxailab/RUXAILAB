import { flushPromises, mount } from '@vue/test-utils'
import { createStore } from 'vuex'
import { createI18n } from 'vue-i18n'
import en from '@/app/plugins/locales/en.json'
import QueueJobsPreview from '@/ux/UserTest/components/manager/QueueJobsPreview.vue'
import { watchStudyJobs } from '@/app/services/jobs/watchStudyJobs'

jest.mock('@/app/services/jobs/watchStudyJobs', () => ({
  watchStudyJobs: jest.fn(),
}))
jest.mock('@/app/services/jobs/cancelQueuedJob', () => ({
  cancelQueuedJob: jest.fn(),
}))

const copy = en.manager.queueJobs
const slot = { template: '<div><slot /></div>' }

const mountPreview = async (jobs) => {
  watchStudyJobs.mockImplementation((_studyId, onChange) => {
    onChange(jobs)
    return jest.fn()
  })

  const wrapper = mount(QueueJobsPreview, {
    global: {
      plugins: [
        createStore({
          getters: {
            test: () => ({
              id: 'study-1',
              testStructure: { userTasks: [{ taskName: 'Checkout' }] },
            }),
            testAnswerDocument: () => ({
              taskAnswers: {
                'user-1': { userDocId: 'user-1', fullName: 'Ana Costa', tasks: {} },
              },
            }),
          },
        }),
        createI18n({ legacy: false, locale: 'en', messages: { en } }),
      ],
      stubs: {
        'v-card': slot,
        'v-card-text': slot,
        'v-table': { template: '<table><slot /></table>' },
        'v-chip': { template: '<span><slot /></span>' },
        'v-icon': true,
        'v-alert': slot,
        'v-progress-linear': true,
        'v-progress-circular': true,
        'v-tooltip': true,
        'v-btn': true,
        ConfirmDialog: true,
      },
    },
  })
  await flushPromises()
  return wrapper
}

const rowCells = (wrapper) =>
  wrapper
    .findAll('tbody tr')
    .map((row) => row.findAll('td').slice(0, 3).map((cell) => cell.text()))

it('labels AI summary jobs by the participants and tasks they cover', async () => {
  const wrapper = await mountPreview([
    {
      id: 'summary-study',
      type: 'transcriptionSummary',
      userDocId: null,
      status: 'queued',
      updatedAt: { seconds: 200 },
    },
    {
      id: 'summary-user',
      type: 'transcriptionSummary',
      userDocId: 'user-1',
      status: 'done',
      updatedAt: { seconds: 100 },
    },
  ])

  expect(rowCells(wrapper)).toEqual([
    [copy.types.transcriptionSummary, copy.allParticipants, copy.allTasks],
    [copy.types.transcriptionSummary, 'Ana Costa', copy.allTasks],
  ])
})

it('keeps the unknown labels for other jobs that lack a participant or task', async () => {
  const wrapper = await mountPreview([
    { id: 'orphan', type: 'transcription', status: 'failed' },
  ])

  expect(rowCells(wrapper)).toEqual([
    [copy.types.transcription, copy.unknownParticipant, copy.unknownTask],
  ])
})
