const mockSaveTestAnswer = jest.fn()
const mockGetAnswerById = jest.fn()
const mockGetMyStudyAnswer = jest.fn()

jest.mock('@/shared/controllers/AnswerController', () => {
  return jest.fn().mockImplementation(() => ({
    saveTestAnswer: mockSaveTestAnswer,
    getAnswerById: mockGetAnswerById,
    getMyStudyAnswer: mockGetMyStudyAnswer,
  }))
})

jest.mock('@/shared/utils/toast', () => ({
  showError: jest.fn(),
}))

jest.mock('@/app/plugins/firebase', () => ({ auth: { currentUser: null } }))

jest.mock('@/ux/Heuristic/utils/statistics', () => ({
  percentage: jest.fn(),
  formatTimeSpentFromMs: jest.fn(),
}))

const AnswerStore = require('@/shared/store/Answer').default
const HeuristicAnswer = require('@/ux/Heuristic/models/HeuristicAnswer').default
const { showError } = require('@/shared/utils/toast')

describe('Answer store', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('getCurrentTestAnswerDoc', () => {
    it('falls back to getMyStudyAnswer when the full answer document is denied', async () => {
      const permissionError = new Error('Missing or insufficient permissions')
      permissionError.code = 'permission-denied'
      const ownAnswerDoc = {
        id: 'answer-1',
        type: 'USER',
        taskAnswers: {
          'user-1': { userDocId: 'user-1' },
        },
      }

      mockGetAnswerById.mockRejectedValue(permissionError)
      mockGetMyStudyAnswer.mockResolvedValue(ownAnswerDoc)

      const commit = jest.fn()

      await AnswerStore.actions.getCurrentTestAnswerDoc({
        commit,
        rootState: {
          Tests: {
            Test: {
              id: 'study-1',
              answersDocId: 'answer-1',
            },
          },
        },
      })

      expect(mockGetAnswerById).toHaveBeenCalledWith('answer-1')
      expect(mockGetMyStudyAnswer).toHaveBeenCalledWith('study-1')
      expect(commit).toHaveBeenCalledWith('SET_ANSWER_DOCUMENT', ownAnswerDoc)
      expect(showError).not.toHaveBeenCalled()
    })
  })

  it.each([
    ['USER', 'taskAnswers'],
    ['HEURISTIC', 'heuristicAnswers'],
    ['CARD_SORTING', 'cardSortingAnswers'],
  ])('filters hidden %s answers from the results getter', (type, key) => {
    const answerDocument = {
      type,
      [key]: {
        visible: { userDocId: 'visible' },
        hidden: { userDocId: 'hidden', hidden: true },
      },
    }

    const result = AnswerStore.getters.testAnswerDocument(
      { testAnswerDocument: answerDocument },
      {},
    )

    expect(Object.keys(result[key])).toEqual(['visible'])
    expect(answerDocument[key].hidden).toEqual({
      userDocId: 'hidden',
      hidden: true,
    })
  })

  it('exposes the unfiltered answer document for the progress table', () => {
    const answerDocument = { type: 'USER', taskAnswers: {} }

    expect(
      AnswerStore.getters.rawTestAnswerDocument({
        testAnswerDocument: answerDocument,
      }),
    ).toBe(answerDocument)
  })

  it('preserves hidden state when serializing heuristic answers', () => {
    const answer = new HeuristicAnswer({ hidden: true })

    expect(answer.toFirestore().hidden).toBe(true)
  })

  it.each(['USER', 'HEURISTIC', 'CARD_SORTING'])(
    'propagates %s persistence failure and releases loading state',
    async (testType) => {
      const error = new Error('save rejected')
      mockSaveTestAnswer.mockRejectedValueOnce(error)
      const commit = jest.fn()
      const consoleError = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      try {
        await expect(
          AnswerStore.actions.saveTestAnswer(
            { commit, state: {}, rootState: {} },
            {
              data: {},
              answersDocId: 'answer-1',
              testType,
              errorMessage: 'Save failed',
            },
          ),
        ).rejects.toBe(error)
        expect(commit).toHaveBeenLastCalledWith('setLoading', false)
        expect(commit).toHaveBeenCalledWith('SET_TOAST', {
          type: 'error',
          message: 'Save failed',
          show: true,
        })
      } finally {
        consoleError.mockRestore()
      }
    },
  )
})

describe('currentCardSortingAnswer getter', () => {
  const { auth } = require('@/app/plugins/firebase')
  const getter = AnswerStore.getters.currentCardSortingAnswer
  const test = { id: 'study-1', testType: 'CARD_SORTING' }
  const state = {
    testAnswerDocument: {
      cardSortingAnswers: {
        'anon-1': { userDocId: 'anon-1', submitted: true },
        participant: { userDocId: 'participant', progress: 40 },
      },
    },
  }

  afterEach(() => {
    auth.currentUser = null
  })

  it('returns the anonymous participant answer so a reload resumes it', () => {
    auth.currentUser = { uid: 'anon-1', isAnonymous: true }

    const answer = getter(state, { test, user: null })

    expect(answer.userDocId).toBe('anon-1')
    expect(answer.submitted).toBe(true)
  })

  it('prefers the signed-in user over the auth account', () => {
    auth.currentUser = { uid: 'anon-1', isAnonymous: true }

    const answer = getter(state, { test, user: { id: 'participant' } })

    expect(answer.userDocId).toBe('participant')
    expect(answer.progress).toBe(40)
  })

  it('returns an empty answer for a non-anonymous account without a profile', () => {
    auth.currentUser = { uid: 'unverified', isAnonymous: false }

    expect(getter(state, { test, user: null })).toEqual({})
  })
})

describe('currentUserTestAnswer getter', () => {
  const getter = AnswerStore.getters.currentUserTestAnswer

  it('creates new post-test answers instead of reusing the study questions', () => {
    const postTest = [
      { title: 'How easy was it?', textField: true },
      { title: 'Would you use it again?', textField: true },
    ]
    const rootState = {
      user: { id: 'participant' },
      test: { testStructure: { postTest, userTasks: [] } },
    }

    const answer = getter(
      { testAnswerDocument: { type: 'USER', taskAnswers: {} } },
      rootState,
    )

    expect(answer.postTestAnswer).toEqual([
      { postTestAnswerId: 0, answer: '' },
      { postTestAnswerId: 1, answer: '' },
    ])
    expect(answer.postTestAnswer).not.toBe(postTest)
  })
})

describe('Answer store completion override', () => {
  it('updates the local task after an admin changes completion', () => {
    const state = {
      testAnswerDocument: {
        taskAnswers: {
          u1: {
            tasks: {
              0: { completed: true, attempted: true },
            },
          },
        },
      },
    }

    AnswerStore.mutations.SET_TASK_COMPLETION_OVERRIDE(state, {
      userId: 'u1',
      taskId: '0',
      fields: {
        completed: false,
        attempted: true,
        participantCompleted: true,
        completedOverridden: true,
      },
    })

    expect(state.testAnswerDocument.taskAnswers.u1.tasks[0]).toMatchObject({
      completed: false,
      participantCompleted: true,
      completedOverridden: true,
    })
  })
})
