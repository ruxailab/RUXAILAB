import { jest } from '@jest/globals'

const mockAnswerGet = jest.fn()
const mockUserGet = jest.fn()
const mockStudyGet = jest.fn()
const mockTranscriptionGet = jest.fn()
const mockJobGet = jest.fn()
const mockJobSet = jest.fn()
const mockJobUpdate = jest.fn()
const mockJobsQueryGet = jest.fn()
const mockSummaryGet = jest.fn()
const mockSummarySet = jest.fn()
const mockEnqueue = jest.fn()
const mockTaskQueue = jest.fn(() => ({ enqueue: mockEnqueue }))
const mockComplete = jest.fn()
const mockCreateClient = jest.fn()
const mockReadConfig = jest.fn()

const jobRef = (id) => ({
  id,
  get: () => mockJobGet(id),
  set: (data, options) => mockJobSet(id, data, options),
  update: (data) => mockJobUpdate(id, data),
})

const mockDb = {
  runTransaction: jest.fn(async (fn) =>
    fn({
      get: (ref) => ref.get(),
      getAll: (...refs) => Promise.all(refs.map((ref) => ref.get())),
      set: (ref, data) => ref.set(data),
      update: (ref, data) => ref.update(data),
    }),
  ),
  doc: jest.fn((documentPath) => {
    if (/^answers\/[^/]+\/analytics\/[^/]+$/.test(documentPath)) {
      return {
        get: () => mockSummaryGet(documentPath),
        set: (data) => mockSummarySet(documentPath, data),
      }
    }
    throw new Error(`Unexpected doc path: ${documentPath}`)
  }),
  collection: jest.fn((collectionName) => {
    if (collectionName === 'answers') {
      return { doc: jest.fn(() => ({ get: mockAnswerGet })) }
    }
    if (collectionName === 'users') {
      return { doc: jest.fn(() => ({ get: mockUserGet })) }
    }
    if (collectionName === 'tests') {
      return {
        doc: jest.fn(() => ({ get: mockStudyGet })),
        where: jest.fn(() => ({
          limit: jest.fn(() => ({ get: jest.fn() })),
        })),
      }
    }
    if (collectionName === 'transcriptions') {
      return {
        doc: jest.fn((id) => ({ get: () => mockTranscriptionGet(id) })),
      }
    }
    if (collectionName === 'jobs') {
      const query = {
        where: jest.fn(() => query),
        get: mockJobsQueryGet,
      }
      return { doc: jest.fn(jobRef), where: jest.fn(() => query) }
    }
    throw new Error(`Unexpected collection: ${collectionName}`)
  }),
}

jest.unstable_mockModule('firebase-admin/functions', () => ({
  getFunctions: () => ({ taskQueue: mockTaskQueue }),
}))

jest.unstable_mockModule('../service/openRouterSummaryClient.js', () => ({
  readSummaryModelConfig: mockReadConfig,
  createOpenRouterSummaryClient: mockCreateClient,
}))

jest.unstable_mockModule('../../../core/firebase/f.firebase.js', () => ({
  getRegion: () => 'us-central1',
  admin: {
    firestore: Object.assign(jest.fn(() => mockDb), {
      FieldValue: {
        serverTimestamp: jest.fn(() => 'mock-server-timestamp'),
      },
    }),
  },
  functions: {
    onCall: jest.fn(({ handler, middlewares = [] }) =>
      middlewares.reduceRight(
        (next, middleware) => (request) =>
          middleware(request, () => next(request)),
        handler,
      ),
    ),
    onTaskDispatched: jest.fn(({ handler }) => handler),
    https: {
      HttpsError: class HttpsError extends Error {
        constructor(code, message, details) {
          super(message)
          this.code = code
          this.details = details
        }
      },
    },
  },
}))

jest.unstable_mockModule('../../../core/firebase/index.js', async () => {
  const firebase = await import('../../../core/firebase/f.firebase.js')
  const middlewares = await import('../../../core/firebase/middlewares.js')
  return {
    admin: firebase.admin,
    functions: firebase.functions,
    getRegion: firebase.getRegion,
    requireAuth: middlewares.requireAuth,
    validateRequest: middlewares.validateRequest,
    mapHttpsError: middlewares.mapHttpsError,
  }
})

const { fail } = await import('../../../core/errors.js')
const { transcriptionSummaryTask } = await import(
  '../interface/transcriptionSummaryTask.js'
)
const { transcriptionSummaryTaskWorker } = await import(
  '../interface/transcriptionSummaryTaskWorker.js'
)

const request = (uid, data) => ({
  auth: uid ? { uid } : null,
  data,
})

const snap = (exists, data, id = null) => ({
  exists,
  id,
  data: () => data,
})

const queuedJob = {
  jobId: 'job-1',
  type: 'transcriptionSummary',
  status: 'queued',
  studyId: 'study-1',
  answersDocId: 'answer-1',
  userDocId: null,
}

const workerRequest = (retryCount = 0) => ({
  retryCount,
  data: {
    jobId: 'job-1',
    type: 'transcriptionSummary',
    uid: 'owner',
    studyId: 'study-1',
    answersDocId: 'answer-1',
    userDocId: null,
    locale: 'en',
  },
})

describe('transcriptionSummaryTask', () => {
  let jobState

  beforeEach(() => {
    jest.clearAllMocks()
    jest.spyOn(console, 'warn').mockImplementation(() => {})

    jobState = { ...queuedJob }
    mockAnswerGet.mockResolvedValue(
      snap(true, {
        studyId: 'study-1',
        taskAnswers: {
          'evaluator-1': {
            tasks: { '0': { transcriptionDocId: 'tr-1' } },
          },
        },
      }),
    )
    mockUserGet.mockResolvedValue(snap(true, { accessLevel: 1 }))
    mockStudyGet.mockResolvedValue(
      snap(
        true,
        {
          answersDocId: 'answer-1',
          testType: 'User',
          testTitle: 'Shop study',
          testAdmin: { userDocId: 'owner' },
          studyRoleMap: { owner: 0 },
          testStructure: { userTasks: [{ taskName: 'Checkout' }] },
        },
        'study-1',
      ),
    )
    mockTranscriptionGet.mockImplementation(async (id) =>
      snap(
        true,
        {
          answersDocId: 'answer-1',
          userDocId: 'evaluator-1',
          taskId: '0',
          updatedAt: { seconds: 100, nanoseconds: 0 },
          evaluator: {
            language: 'en',
            transcript: 'The checkout button is hidden',
            segments: [{ start: 4, end: 8, text: 'The checkout button is hidden' }],
          },
          moderator: { language: 'en', transcript: '', segments: [] },
        },
        id,
      ),
    )
    mockJobsQueryGet.mockResolvedValue({ docs: [] })
    mockJobGet.mockImplementation(async (id) => snap(true, jobState, id))
    mockJobSet.mockResolvedValue(undefined)
    mockJobUpdate.mockImplementation(async (_id, data) => {
      jobState = { ...jobState, ...data }
    })
    mockEnqueue.mockResolvedValue(undefined)
    mockSummaryGet.mockResolvedValue(snap(false, null))
    mockSummarySet.mockResolvedValue(undefined)
    mockComplete.mockResolvedValue({
      overview: 'One participant could not find checkout.',
      findings: [
        {
          category: 'pain_point',
          title: 'Hidden checkout',
          detail: 'The button was hard to find.',
          evidence: [{ source: 'P1-T1', quote: 'checkout button is hidden' }],
        },
      ],
      limitations: 'One participant.',
    })
    mockReadConfig.mockReturnValue({ apiKey: 'test-key', model: 'test/model' })
    mockCreateClient.mockReturnValue({ model: 'test/model', complete: mockComplete })
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  describe('callable', () => {
    it('requires authentication', async () => {
      await expect(
        transcriptionSummaryTask(request(null, { answersDocId: 'answer-1' })),
      ).rejects.toMatchObject({ code: 'unauthenticated' })
    })

    it('requires answersDocId', async () => {
      await expect(
        transcriptionSummaryTask(request('owner', { studyId: 'study-1' })),
      ).rejects.toMatchObject({ code: 'invalid-argument' })
    })

    it('rejects callers without study permission', async () => {
      await expect(
        transcriptionSummaryTask(
          request('stranger', { answersDocId: 'answer-1', studyId: 'study-1' }),
        ),
      ).rejects.toMatchObject({
        code: 'permission-denied',
        details: { reason: 'permissionDenied' },
      })
      expect(mockEnqueue).not.toHaveBeenCalled()
    })

    it('sends the cause to the client when no model is configured', async () => {
      mockReadConfig.mockReturnValue({ apiKey: null, model: 'test/model' })

      await expect(
        transcriptionSummaryTask(
          request('owner', { answersDocId: 'answer-1', studyId: 'study-1' }),
        ),
      ).rejects.toMatchObject({
        code: 'failed-precondition',
        details: { reason: 'modelNotConfigured' },
      })
      expect(mockJobSet).not.toHaveBeenCalled()
    })

    it('queues the job on the summary worker', async () => {
      const result = await transcriptionSummaryTask(
        request('owner', {
          answersDocId: 'answer-1',
          studyId: 'study-1',
          locale: 'es',
        }),
      )

      expect(result).toMatchObject({ status: 'queued', reused: false })
      expect(mockTaskQueue).toHaveBeenCalledWith(
        'locations/us-central1/functions/transcriptionSummaryTaskWorker',
      )
      expect(mockJobSet).toHaveBeenCalledWith(
        result.jobId,
        expect.objectContaining({
          type: 'transcriptionSummary',
          status: 'queued',
          studyId: 'study-1',
          answersDocId: 'answer-1',
          userDocId: null,
          locale: 'es',
          summaryDocId: 'transcriptionSummary',
        }),
        { merge: true },
      )
      expect(mockEnqueue).toHaveBeenCalledWith(
        expect.objectContaining({ jobId: result.jobId, uid: 'owner' }),
        { id: result.jobId },
      )
    })
  })

  describe('worker', () => {
    it('generates and saves the summary, then marks the job done', async () => {
      await transcriptionSummaryTaskWorker(workerRequest())

      expect(mockComplete).toHaveBeenCalledTimes(1)
      expect(mockSummarySet).toHaveBeenCalledWith(
        'answers/answer-1/analytics/transcriptionSummary',
        expect.objectContaining({
          scope: 'study',
          strategy: 'direct',
          model: 'test/model',
          transcriptionIds: ['tr-1'],
          findings: [
            expect.objectContaining({
              evidence: [
                {
                  userDocId: 'evaluator-1',
                  taskId: '0',
                  quote: 'checkout button is hidden',
                  time: 4,
                },
              ],
            }),
          ],
        }),
      )
      expect(jobState).toMatchObject({
        status: 'done',
        strategy: 'direct',
        participantCount: 1,
        error: null,
      })
    })

    it('marks the job failed without retrying on a permanent error', async () => {
      mockCreateClient.mockImplementation(() =>
        fail('failed-precondition', 'The transcription summary model is not configured'),
      )

      await expect(transcriptionSummaryTaskWorker(workerRequest())).resolves.toBeUndefined()

      expect(jobState).toMatchObject({
        status: 'failed',
        error: 'The transcription summary model is not configured',
      })
      expect(mockSummarySet).not.toHaveBeenCalled()
    })

    it('lets Cloud Tasks retry a temporary error until the last attempt', async () => {
      mockComplete.mockRejectedValue(new Error('The summary model is unavailable'))

      await expect(transcriptionSummaryTaskWorker(workerRequest(0))).rejects.toThrow(
        'The summary model is unavailable',
      )
      expect(jobState.status).toBe('processing')

      await expect(transcriptionSummaryTaskWorker(workerRequest(2))).rejects.toThrow(
        'The summary model is unavailable',
      )
      expect(jobState).toMatchObject({
        status: 'failed',
        error: 'The summary model is unavailable',
      })
    })

    it('skips a job that was already completed', async () => {
      jobState = { ...queuedJob, status: 'done' }

      await transcriptionSummaryTaskWorker(workerRequest())

      expect(mockComplete).not.toHaveBeenCalled()
      expect(mockSummarySet).not.toHaveBeenCalled()
    })
  })
})
