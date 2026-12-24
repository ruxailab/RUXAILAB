import { jest } from '@jest/globals'

const mockAnswerGet = jest.fn()
const mockUserGet = jest.fn()
const mockStudyGet = jest.fn()
const mockMultimodalQueryGet = jest.fn()
const mockTestsWhereGet = jest.fn()
const mockBatchDelete = jest.fn()
const mockBatchCommit = jest.fn()

const mockDb = {
  batch: jest.fn(() => ({
    delete: mockBatchDelete,
    commit: mockBatchCommit,
  })),
  collection: jest.fn((collectionName) => {
    if (collectionName === 'answers') {
      return {
        doc: jest.fn(() => ({
          get: mockAnswerGet,
          update: jest.fn(),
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
      const whereChain = {
        where: jest.fn(() => whereChain),
        get: mockMultimodalQueryGet,
      }
      return {
        doc: jest.fn((id) => ({
          id,
          path: `multimodalSentiment/${id}`,
        })),
        where: jest.fn(() => whereChain),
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

const { multimodalSentimentDeleteByUser } = await import(
  '../interface/multimodalSentimentDeleteByUser.js'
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

describe('multimodalSentimentDeleteByUser', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockAnswerGet.mockResolvedValue(
      snap(true, {
        studyId: 'study-1',
        taskAnswers: { 'evaluator-1': { tasks: {} } },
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
    mockBatchCommit.mockResolvedValue(undefined)
    mockMultimodalQueryGet.mockResolvedValue({
      docs: [
        {
          id: 'ms-1',
          data: () => ({
            answersDocId: 'answer-1',
            userDocId: 'evaluator-1',
            taskId: '0',
          }),
        },
        {
          id: 'ms-2',
          data: () => ({
            answersDocId: 'answer-1',
            userDocId: 'evaluator-1',
            taskId: '1',
          }),
        },
      ],
    })
  })

  it('requires authentication', async () => {
    await expect(
      multimodalSentimentDeleteByUser(
        request(null, {
          answersDocId: 'answer-1',
          userDocId: 'evaluator-1',
        }),
      ),
    ).rejects.toMatchObject({ code: 'unauthenticated' })
  })

  it('deletes every document for the user answer', async () => {
    const result = await multimodalSentimentDeleteByUser(
      request('owner', {
        answersDocId: 'answer-1',
        userDocId: 'evaluator-1',
        studyId: 'study-1',
      }),
    )

    expect(mockBatchDelete).toHaveBeenCalledTimes(2)
    expect(mockBatchCommit).toHaveBeenCalled()
    expect(result).toEqual({
      deletedCount: 2,
      answersDocId: 'answer-1',
      userDocId: 'evaluator-1',
    })
  })
})
