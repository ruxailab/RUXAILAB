import { jest } from '@jest/globals'

const mockAnswerGet = jest.fn()
const mockAnswerUpdate = jest.fn()
const mockUserGet = jest.fn()
const mockStudyGet = jest.fn()
const mockMultimodalGet = jest.fn()
const mockMultimodalDelete = jest.fn()
const mockTestsWhereGet = jest.fn()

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
          get: () => mockMultimodalGet(id),
          delete: () => mockMultimodalDelete(id),
        })),
      }
    }
    throw new Error(`Unexpected collection: ${collectionName}`)
  }),
}

jest.unstable_mockModule('../../../core/firebase/f.firebase.js', () => ({
  admin: {
    firestore: Object.assign(jest.fn(() => mockDb), {
      FieldValue: {
        serverTimestamp: jest.fn(() => 'mock-server-timestamp'),
      },
    }),
  },
  functions: {
    onCall: jest.fn(({ handler, middlewares = [] }) => {
      const composed = middlewares.reduceRight(
        (next, middleware) => (request) =>
          middleware(request, () => next(request)),
        handler,
      )
      return composed
    }),
    https: {
      HttpsError: class HttpsError extends Error {
        constructor(code, message) {
          super(message)
          this.code = code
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
    requireAuth: middlewares.requireAuth,
    validateRequest: middlewares.validateRequest,
    mapHttpsError: middlewares.mapHttpsError,
  }
})

const { multimodalSentimentDelete } = await import(
  '../interface/multimodalSentimentDelete.js'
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

describe('multimodalSentimentDelete', () => {
  let answerState

  beforeEach(() => {
    jest.clearAllMocks()

    answerState = {
      studyId: 'study-1',
      taskAnswers: {
        'evaluator-1': {
          tasks: {
            '0': {
              multimodalSentimentDocId: 'ms-1',
            },
          },
        },
      },
    }

    mockAnswerGet.mockImplementation(async () => snap(true, answerState))
    mockAnswerUpdate.mockImplementation(async (payload) => {
      const key = Object.keys(payload)[0]
      const match = key.match(
        /^taskAnswers\.([^.]+)\.tasks\.([^.]+)\.multimodalSentimentDocId$/,
      )
      if (match) {
        const [, userDocId, taskId] = match
        answerState.taskAnswers[userDocId].tasks[taskId].multimodalSentimentDocId =
          payload[key]
      }
    })
    mockUserGet.mockResolvedValue(snap(true, { accessLevel: 1 }))
    mockStudyGet.mockResolvedValue(
      snap(true, {
        answersDocId: 'answer-1',
        testAdmin: { userDocId: 'owner' },
        studyRoleMap: { owner: 0 },
      }),
    )
    mockMultimodalGet.mockImplementation(async (id) => {
      if (id !== 'ms-1') return snap(false, null, id)
      return snap(
        true,
        {
          answersDocId: 'answer-1',
          userDocId: 'evaluator-1',
          taskId: '0',
          durationSeconds: 10,
          modalitiesPresent: {},
          counts: {},
          report: {},
          fusedTimeline: [],
          features: { webcam: [], audio: [], screen: [], mouse: [] },
          aggregates: {},
        },
        id,
      )
    })
    mockMultimodalDelete.mockResolvedValue(undefined)
  })

  it('requires authentication', async () => {
    await expect(
      multimodalSentimentDelete(
        request(null, { multimodalSentimentDocId: 'ms-1' }),
      ),
    ).rejects.toMatchObject({ code: 'unauthenticated' })
  })

  it('deletes the document and clears the task pointer', async () => {
    const result = await multimodalSentimentDelete(
      request('owner', {
        multimodalSentimentDocId: 'ms-1',
        studyId: 'study-1',
      }),
    )

    expect(mockMultimodalDelete).toHaveBeenCalledWith('ms-1')
    expect(mockAnswerUpdate).toHaveBeenCalledWith({
      'taskAnswers.evaluator-1.tasks.0.multimodalSentimentDocId': null,
    })
    expect(result).toEqual({
      id: 'ms-1',
      answersDocId: 'answer-1',
      userDocId: 'evaluator-1',
      taskId: '0',
      multimodalSentimentDocId: null,
    })
  })
})
