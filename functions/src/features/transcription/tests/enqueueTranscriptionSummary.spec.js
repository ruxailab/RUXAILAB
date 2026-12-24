import { jest } from '@jest/globals'
import {
  EnqueueTranscriptionSummaryService,
  TRANSCRIPTION_SUMMARY_JOB_TYPE,
} from '../service/EnqueueTranscriptionSummaryService.js'

const NOW = 1_700_000_000_000
const minutesAgo = (minutes) => ({ seconds: (NOW - minutes * 60_000) / 1000 })

const study = {
  id: 'study-1',
  answersDocId: 'answer-1',
  testType: 'User',
  testAdmin: { userDocId: 'owner' },
  studyRoleMap: { manager: 4, observer: 3 },
}

const answer = {
  studyId: 'study-1',
  taskAnswers: {
    'user-a': { tasks: { '0': { transcriptionDocId: 'tr-a0' } } },
    'user-b': { tasks: { '0': { audioRecordURL: 'https://cdn/b0.webm' } } },
    'user-silent': { tasks: { '0': { transcriptionDocId: 'tr-silent' } } },
  },
}

const speech = (id, text) => ({
  id,
  evaluator: { transcript: text, segments: [{ start: 0, end: 2, text }] },
  moderator: { transcript: '', segments: [] },
})

const transcriptions = new Map([
  ['tr-a0', speech('tr-a0', 'The checkout button is hidden')],
  ['tr-silent', speech('tr-silent', '')],
])

const pendingJob = (overrides = {}) => ({
  id: 'job-existing',
  jobId: 'job-existing',
  type: TRANSCRIPTION_SUMMARY_JOB_TYPE,
  status: 'queued',
  studyId: 'study-1',
  answersDocId: 'answer-1',
  userDocId: null,
  locale: 'en',
  updatedAt: minutesAgo(1),
  ...overrides,
})

const setup = ({
  jobs = [],
  answerDoc = answer,
  studyDoc = study,
  modelConfigured = true,
} = {}) => {
  const jobRepository = {
    listByStudyAndType: jest.fn(async () => jobs),
    set: jest.fn(async () => {}),
    update: jest.fn(async () => {}),
  }
  const taskQueue = { enqueue: jest.fn(async () => {}) }
  const service = new EnqueueTranscriptionSummaryService({
    answerRepository: { get: jest.fn(async () => answerDoc) },
    userRepository: { isSuperAdmin: jest.fn(async () => false) },
    studyRepository: {
      get: jest.fn(async () => studyDoc),
      findByAnswersDocId: jest.fn(async () => studyDoc),
    },
    transcriptionRepository: {
      get: jest.fn(async (id) => transcriptions.get(id) || null),
    },
    jobRepository,
    taskQueue,
    FieldValue: { serverTimestamp: () => 'server-ts' },
    modelConfigured,
    now: () => NOW,
  })
  return { service, jobRepository, taskQueue }
}

const run = (service, input = {}, uid = 'owner') =>
  service.execute({ uid, input: { answersDocId: 'answer-1', ...input } })

describe('EnqueueTranscriptionSummaryService', () => {
  it('queues a study summary job', async () => {
    const { service, jobRepository, taskQueue } = setup()

    const result = await run(service, { locale: 'es-ES' })

    expect(result).toEqual({
      status: 'queued',
      jobId: expect.any(String),
      jobDocId: result.jobId,
      reused: false,
    })
    expect(jobRepository.listByStudyAndType).toHaveBeenCalledWith(
      'study-1',
      TRANSCRIPTION_SUMMARY_JOB_TYPE,
    )
    expect(jobRepository.set).toHaveBeenCalledWith(
      result.jobId,
      expect.objectContaining({
        type: TRANSCRIPTION_SUMMARY_JOB_TYPE,
        status: 'queued',
        uid: 'owner',
        studyId: 'study-1',
        answersDocId: 'answer-1',
        userDocId: null,
        locale: 'es',
        summaryDocId: 'transcriptionSummary',
        updatedAt: 'server-ts',
      }),
    )
    expect(taskQueue.enqueue).toHaveBeenCalledWith(
      {
        jobId: result.jobId,
        type: TRANSCRIPTION_SUMMARY_JOB_TYPE,
        uid: 'owner',
        studyId: 'study-1',
        answersDocId: 'answer-1',
        userDocId: null,
        locale: 'es',
      },
      { id: result.jobId },
    )
  })

  it('queues a participant summary under its own document', async () => {
    const { service, jobRepository } = setup()

    await run(service, { userDocId: 'user-a' })

    expect(jobRepository.set).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        userDocId: 'user-a',
        locale: 'en',
        summaryDocId: 'transcriptionSummary__user-a',
      }),
    )
  })

  it.each([
    ['queued', minutesAgo(1)],
    ['processing', minutesAgo(25)],
  ])('reuses a %s job for the same scope', async (status, updatedAt) => {
    const { service, jobRepository, taskQueue } = setup({
      jobs: [pendingJob({ status, updatedAt })],
    })

    await expect(run(service)).resolves.toEqual({
      status,
      jobId: 'job-existing',
      jobDocId: 'job-existing',
      reused: true,
    })
    expect(jobRepository.set).not.toHaveBeenCalled()
    expect(taskQueue.enqueue).not.toHaveBeenCalled()
  })

  it.each([
    ['another participant', { userDocId: 'user-a' }],
    ['another answers document', { answersDocId: 'answer-2' }],
    ['a job in another language', { locale: 'es' }],
    ['a finished job', { status: 'done' }],
    ['a failed job', { status: 'failed' }],
    ['a job stuck for over 30 minutes', { status: 'processing', updatedAt: minutesAgo(31) }],
  ])('does not reuse %s', async (_label, overrides) => {
    const { service, taskQueue } = setup({ jobs: [pendingJob(overrides)] })

    const result = await run(service)

    expect(result.reused).toBe(false)
    expect(taskQueue.enqueue).toHaveBeenCalledTimes(1)
  })

  it('does not reuse a study job for a participant request', async () => {
    const { service, taskQueue } = setup({ jobs: [pendingJob()] })

    const result = await run(service, { userDocId: 'user-a' })

    expect(result.reused).toBe(false)
    expect(taskQueue.enqueue).toHaveBeenCalledTimes(1)
  })

  it('fails when the scope has no transcriptions', async () => {
    const { service, taskQueue } = setup()

    await expect(run(service, { userDocId: 'user-b' })).rejects.toMatchObject({
      code: 'failed-precondition',
    })
    expect(taskQueue.enqueue).not.toHaveBeenCalled()
  })

  it('rejects a scope whose recordings have no participant speech', async () => {
    const { service, taskQueue } = setup()

    await expect(run(service, { userDocId: 'user-silent' })).rejects.toMatchObject({
      code: 'failed-precondition',
    })
    expect(taskQueue.enqueue).not.toHaveBeenCalled()
  })

  it('rejects answers that belong to another study', async () => {
    const { service, taskQueue } = setup({
      answerDoc: { ...answer, studyId: 'study-2' },
    })

    await expect(run(service)).rejects.toMatchObject({ code: 'invalid-argument' })
    expect(taskQueue.enqueue).not.toHaveBeenCalled()
  })

  it.each([
    [
      'noTranscriptions',
      'failed-precondition',
      { input: { userDocId: 'user-silent' } },
    ],
    [
      'incompatibleStudy',
      'failed-precondition',
      { options: { studyDoc: { ...study, testType: 'CARD_SORTING' } } },
    ],
    ['permissionDenied', 'permission-denied', { uid: 'observer' }],
    [
      'modelNotConfigured',
      'failed-precondition',
      { options: { modelConfigured: false } },
    ],
  ])('reports the cause %s', async (reason, code, { options, input, uid }) => {
    const { service, taskQueue, jobRepository } = setup(options)

    await expect(run(service, input, uid)).rejects.toMatchObject({
      code,
      details: { reason },
    })
    expect(jobRepository.set).not.toHaveBeenCalled()
    expect(taskQueue.enqueue).not.toHaveBeenCalled()
  })

  it('checks access before queueing', async () => {
    const { service, taskQueue } = setup()

    await expect(run(service, {}, 'observer')).rejects.toMatchObject({
      code: 'permission-denied',
    })
    await expect(run(service, { userDocId: 'nobody' })).rejects.toMatchObject({
      code: 'not-found',
    })
    expect(taskQueue.enqueue).not.toHaveBeenCalled()
  })

  it('marks the job failed when Cloud Tasks rejects it', async () => {
    const { service, jobRepository, taskQueue } = setup()
    taskQueue.enqueue.mockRejectedValue(new Error('queue down'))

    await expect(run(service)).rejects.toThrow('queue down')
    expect(jobRepository.update).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ status: 'failed', error: 'queue down' }),
    )
  })
})
