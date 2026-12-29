import { jest } from '@jest/globals'
import { FirestoreUserRepository } from '../../../shared/repositories/FirestoreUserRepository.js'
import { FirestoreAnswerRepository } from '../../../shared/repositories/FirestoreAnswerRepository.js'
import { FirestoreStudyRepository } from '../../../shared/repositories/FirestoreStudyRepository.js'
import { FirestoreMultimodalSentimentRepository } from '../repositories/FirestoreMultimodalSentimentRepository.js'
import { AnalyzeMultimodalSentimentTaskService } from '../service/AnalyzeMultimodalSentimentTaskService.js'
import { ProcessMultimodalSentimentTaskService } from '../service/ProcessMultimodalSentimentTaskService.js'
import { mapProcessTaskResult } from '../service/mapProcessTaskResult.js'

const mockAnswerGet = jest.fn()
const mockAnswerUpdate = jest.fn()
const mockUserGet = jest.fn()
const mockStudyGet = jest.fn()
const mockTestsWhereGet = jest.fn()
const mockMultimodalGet = jest.fn()
const mockMultimodalSet = jest.fn()

const multimodalStore = new Map()

const mockDb = {
  collection: jest.fn((collectionName) => {
    if (collectionName === 'answers') {
      return {
        doc: jest.fn(() => ({
          get: mockAnswerGet,
          update: mockAnswerUpdate,
        })),
      }
    }
    if (collectionName === 'users') {
      return {
        doc: jest.fn(() => ({
          get: mockUserGet,
        })),
      }
    }
    if (collectionName === 'tests') {
      return {
        doc: jest.fn(() => ({
          get: mockStudyGet,
        })),
        where: jest.fn(() => ({
          limit: jest.fn(() => ({
            get: mockTestsWhereGet,
          })),
        })),
      }
    }
    if (collectionName === 'multimodalSentiment') {
      return {
        doc: jest.fn((id) => ({
          get: async () => {
            mockMultimodalGet(id)
            const data = multimodalStore.get(id)
            return {
              exists: Boolean(data),
              id,
              data: () => data,
            }
          },
          set: async (payload) => {
            mockMultimodalSet(id, payload)
            multimodalStore.set(id, payload)
          },
        })),
      }
    }
    throw new Error(`Unexpected collection: ${collectionName}`)
  }),
}

const FieldValue = {
  serverTimestamp: () => 'mock-server-timestamp',
}

function multimodalSentimentTask(request) {
  const service = new ProcessMultimodalSentimentTaskService({
    analyzeService: new AnalyzeMultimodalSentimentTaskService({
      userRepository: new FirestoreUserRepository(mockDb),
      answerRepository: new FirestoreAnswerRepository(mockDb),
      studyRepository: new FirestoreStudyRepository(mockDb),
      multimodalSentimentRepository: new FirestoreMultimodalSentimentRepository(
        mockDb,
      ),
      FieldValue,
      multimodalSentimentApiBaseUrl: process.env.MULTIMODAL_SENTIMENT_API_BASE_URL,
    }),
  })
  return service.execute({ uid: request.auth?.uid, input: request.data || {} })
}

const request = (uid, data) => ({
  auth: uid ? { uid } : null,
  data,
})

const snap = (exists, data, id = null) => ({
  exists,
  id,
  data: () => data,
})

const apiPayload = {
  study_id: 'study-1',
  answers_doc_id: 'answer-1',
  user_doc_id: 'evaluator-1',
  task_id: '0',
  duration_seconds: 10,
  modalities_present: {
    webcam: true,
    audio: true,
    screen: false,
    mouse_tracking: true,
  },
  counts: {
    webcam_samples: 1,
    audio_segments: 0,
    screen_samples: 0,
    mouse_windows: 1,
    fused_windows: 2,
  },
  report: {
    architecture: 'B',
    description: 'Architecture B',
    duration_seconds: 10,
    report_path: '/tmp/report.json',
    outputs: { fused: '/tmp/fused.jsonl' },
    inputs: {
      webcam_video: '/tmp/assets/webcam/clip.webm',
      audio_source: null,
      screen_video: null,
      mouse_tracking: 'mouse.ndjson',
    },
    notes: ['Sentimento proxy: neutral'],
    config: {
      output_dir: '/tmp/work',
      fusion: { window_seconds: 5 },
    },
  },
  fused_timeline: [
    {
      window_start: 0,
      window_end: 5,
      webcam: { available: true, valence_proxy_mean: -0.02, ocr_text: 'no' },
      audio: { available: true },
      screen: { available: false },
      mouse: { available: true },
      signals: {
        sentiment: 'neutral',
        sentiment_score: -0.02,
        engagement: 'high',
        cognitive_load: 'medium',
        frustration_risk: 'low',
        confidence: 'high',
      },
      notes: ['window 0'],
    },
    {
      window_start: 5,
      window_end: 10,
      webcam: { available: true },
      audio: { available: false },
      signals: {
        sentiment: 'positive',
        sentiment_score: 0.22,
        engagement: 'high',
        cognitive_load: 'low',
        frustration_risk: 'low',
        confidence: 'medium',
      },
      notes: [],
    },
  ],
  features: {
    webcam: [{ timestamp: 0, valence_proxy: -0.02, arousal_proxy: 0.1 }],
    audio: [],
    screen: [],
    mouse: [{ timestamp: 0, click_count: 4, pauses_before_click: 1 }],
  },
}

describe('multimodalSentimentTask', () => {
  const originalFetch = global.fetch
  const savedBaseUrl = process.env.MULTIMODAL_SENTIMENT_API_BASE_URL

  beforeEach(() => {
    jest.clearAllMocks()
    multimodalStore.clear()
    process.env.MULTIMODAL_SENTIMENT_API_BASE_URL = 'http://architecture-b.test'

    mockAnswerGet.mockResolvedValue(
      snap(true, {
        studyId: 'study-1',
        taskAnswers: {
          'evaluator-1': {
            tasks: {
              '0': {
                webcamRecordURL: 'https://storage/webcam.webm',
                audioRecordURL: 'https://storage/audio.webm',
              },
            },
          },
        },
      }),
    )
    mockUserGet.mockResolvedValue(snap(true, { accessLevel: 1 }))
    mockStudyGet.mockResolvedValue(
      snap(true, {
        answersDocId: 'answer-1',
        testAdmin: { userDocId: 'owner' },
        studyRoleMap: { owner: 0 },
      }),
    )
    mockAnswerUpdate.mockResolvedValue(undefined)

    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => apiPayload,
    }))
  })

  afterEach(() => {
    global.fetch = originalFetch
    process.env.MULTIMODAL_SENTIMENT_API_BASE_URL = savedBaseUrl
  })

  it('fails when media is missing', async () => {
    mockAnswerGet.mockResolvedValue(
      snap(true, {
        studyId: 'study-1',
        taskAnswers: {
          'evaluator-1': {
            tasks: {
              '0': {},
            },
          },
        },
      }),
    )

    await expect(
      multimodalSentimentTask(
        request('owner', {
          answersDocId: 'answer-1',
          userDocId: 'evaluator-1',
          taskId: '0',
          studyId: 'study-1',
        }),
      ),
    ).rejects.toMatchObject({ code: 'failed-precondition' })
  })

  it('fails when webcam or audio is missing', async () => {
    mockAnswerGet.mockResolvedValue(
      snap(true, {
        studyId: 'study-1',
        taskAnswers: {
          'evaluator-1': {
            tasks: {
              '0': {
                webcamRecordURL: 'https://storage/webcam.webm',
                screenRecordURL: 'https://storage/screen.webm',
                browserTrackingURL: 'https://storage/mouse.ndjson',
              },
            },
          },
        },
      }),
    )

    await expect(
      multimodalSentimentTask(
        request('owner', {
          answersDocId: 'answer-1',
          userDocId: 'evaluator-1',
          taskId: '0',
          studyId: 'study-1',
        }),
      ),
    ).rejects.toMatchObject({ code: 'failed-precondition' })
  })

  it('fails when task is not found', async () => {
    mockAnswerGet.mockResolvedValue(
      snap(true, {
        studyId: 'study-1',
        taskAnswers: {
          'evaluator-1': {
            tasks: {},
          },
        },
      }),
    )

    await expect(
      multimodalSentimentTask(
        request('owner', {
          answersDocId: 'answer-1',
          userDocId: 'evaluator-1',
          taskId: '0',
          studyId: 'study-1',
        }),
      ),
    ).rejects.toMatchObject({ code: 'not-found' })
  })

  it('calls Architecture B, stores the process_task DTO, and writes the pointer', async () => {
    const result = await multimodalSentimentTask(
      request('owner', {
        answersDocId: 'answer-1',
        userDocId: 'evaluator-1',
        taskId: '0',
        studyId: 'study-1',
      }),
    )

    expect(global.fetch).toHaveBeenCalledWith(
      'http://architecture-b.test/process_task',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          study_id: 'study-1',
          answers_doc_id: 'answer-1',
          user_doc_id: 'evaluator-1',
          task_id: '0',
        }),
      }),
    )
    expect(mockMultimodalSet).toHaveBeenCalledWith(
      'answer-1__evaluator-1__0',
      expect.objectContaining({
        answersDocId: 'answer-1',
        userDocId: 'evaluator-1',
        taskId: '0',
        durationSeconds: 10,
        modalitiesPresent: {
          webcam: true,
          audio: true,
          screen: false,
          mouseTracking: true,
        },
        report: expect.objectContaining({
          architecture: 'B',
          inputs: expect.objectContaining({
            webcam_video: 'clip.webm',
            mouse_tracking: 'mouse.ndjson',
          }),
        }),
        fusedTimeline: [
          expect.objectContaining({
            window_start: 0,
            window_end: 5,
            webcam: expect.objectContaining({ available: true }),
            signals: expect.objectContaining({
              sentiment: 'neutral',
              sentiment_score: -0.02,
              cognitive_load: 'medium',
            }),
          }),
          expect.objectContaining({
            window_start: 5,
            window_end: 10,
            signals: expect.objectContaining({ sentiment: 'positive' }),
          }),
        ],
        features: expect.objectContaining({
          webcam: [expect.objectContaining({ valence_proxy: -0.02 })],
          mouse: [expect.objectContaining({ click_count: 4 })],
          audio: [],
          screen: [],
        }),
        aggregates: expect.objectContaining({
          clickCount: 4,
          pausesBeforeClick: 1,
          engagementMode: 'high',
        }),
      }),
    )
    const stored = mockMultimodalSet.mock.calls[0][1]
    expect(stored.report.report_path).toBeUndefined()
    expect(stored.report.outputs).toBeUndefined()
    expect(stored.report.config.output_dir).toBeUndefined()
    expect(stored.timeline).toBeUndefined()
    expect(mockAnswerUpdate).toHaveBeenCalledWith({
      'taskAnswers.evaluator-1.tasks.0.multimodalSentimentDocId':
        'answer-1__evaluator-1__0',
    })
    expect(result).toMatchObject({
      answersDocId: 'answer-1',
      userDocId: 'evaluator-1',
      taskId: '0',
      multimodalSentimentDocId: 'answer-1__evaluator-1__0',
    })
  })

  it('updates the existing document on re-analyze without changing the pointer', async () => {
    multimodalStore.set('ms-existing', {
      answersDocId: 'answer-1',
      userDocId: 'evaluator-1',
      taskId: '0',
      durationSeconds: 1,
      modalitiesPresent: {},
      counts: {},
      report: {},
      fusedTimeline: [],
      features: { webcam: [], audio: [], screen: [], mouse: [] },
      aggregates: {},
      createdAt: 'old',
      updatedAt: 'old',
    })

    mockAnswerGet.mockResolvedValue(
      snap(true, {
        studyId: 'study-1',
        taskAnswers: {
          'evaluator-1': {
            tasks: {
              '0': {
                webcamRecordURL: 'https://storage/webcam.webm',
                audioRecordURL: 'https://storage/audio.webm',
                multimodalSentimentDocId: 'ms-existing',
              },
            },
          },
        },
      }),
    )

    await multimodalSentimentTask(
      request('owner', {
        answersDocId: 'answer-1',
        userDocId: 'evaluator-1',
        taskId: '0',
        studyId: 'study-1',
      }),
    )

    expect(mockMultimodalSet).toHaveBeenCalledWith(
      'ms-existing',
      expect.objectContaining({
        durationSeconds: 10,
        createdAt: 'old',
      }),
    )
    expect(mockAnswerUpdate).not.toHaveBeenCalled()
  })

  it('keeps fused_timeline window payloads from the API body', () => {
    const mapped = mapProcessTaskResult(apiPayload)
    expect(mapped.fusedTimeline[0].webcam.ocr_text).toBe('no')
    expect(mapped.fusedTimeline[0].webcam.valence_proxy_mean).toBe(-0.02)
    expect(mapped.features.mouse[0].click_count).toBe(4)
  })
})
