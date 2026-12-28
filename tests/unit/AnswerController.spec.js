jest.mock('firebase/firestore', () => ({
  doc: jest.fn(),
  updateDoc: jest.fn(),
  collection: jest.fn(),
  getDocs: jest.fn(),
  getDoc: jest.fn(),
  addDoc: jest.fn(),
  deleteDoc: jest.fn(),
  deleteField: jest.fn(() => 'DELETE_FIELD'),
}))

jest.mock('@/app/plugins/firebase', () => ({
  db: {},
}))

jest.mock('@/app/plugins/firebase/FirebaseFunctionsService', () => ({
  FirebaseFunctionsController: {
    callHttpsCallableFunction: jest.fn(),
  },
}))

const mockGetById = jest.fn()
const mockUpdate = jest.fn()

jest.mock('../../src/features/auth/controllers/UserController', () => {
  return jest.fn().mockImplementation(() => ({
    getById: mockGetById,
    update: mockUpdate,
  }))
})

jest.mock('@/shared/constants/methodDefinitions', () => ({
  instantiateStudyAnswerByType: jest.fn((type, data) => data),
  STUDY_TYPES: {
    HEURISTIC: 'HEURISTIC',
    USER: 'USER',
  },
}))

jest.mock('@/ux/UserTest/models/UserStudyEvaluatorAnswer', () => {
  return jest.fn().mockImplementation((data) => ({
    ...data,
    toFirestore: jest.fn().mockReturnValue(data),
  }))
})

const AnswerController =
  require('@/shared/controllers/AnswerController').default
const {
  FirebaseFunctionsController,
} = require('@/app/plugins/firebase/FirebaseFunctionsService')
const {
  instantiateStudyAnswerByType,
} = require('@/shared/constants/methodDefinitions')

describe('AnswerController', () => {
  let answerController

  beforeEach(() => {
    jest.clearAllMocks()
    instantiateStudyAnswerByType.mockImplementation((type, data) => data)
    answerController = new AnswerController()
  })

  describe('Structure', () => {
    it('should have getAnswerById method', () => {
      expect(typeof answerController.getAnswerById).toBe('function')
    })

    it('should have getMyStudyAnswer method', () => {
      expect(typeof answerController.getMyStudyAnswer).toBe('function')
    })

    it('should have createAnswer method', () => {
      expect(typeof answerController.createAnswer).toBe('function')
    })

    it('should have updateUserAnswer method', () => {
      expect(typeof answerController.updateUserAnswer).toBe('function')
    })

    it('should have removeUserAnswer method', () => {
      expect(typeof answerController.removeUserAnswer).toBe('function')
    })

    it('should have saveTestAnswer method', () => {
      expect(typeof answerController.saveTestAnswer).toBe('function')
    })

    it('should have updateTaskAnswer method', () => {
      expect(typeof answerController.updateTaskAnswer).toBe('function')
    })

    it('should have updateTaskTranscriptionMeta method', () => {
      expect(typeof answerController.updateTaskTranscriptionMeta).toBe(
        'function',
      )
    })
  })

  describe('createAnswer', () => {
    it('should call parent create with correct collection', async () => {
      const mockPayload = {
        type: 'HEURISTIC',
        toFirestore: jest.fn().mockReturnValue({ type: 'HEURISTIC' }),
      }
      const createSpy = jest
        .spyOn(
          Object.getPrototypeOf(Object.getPrototypeOf(answerController)),
          'create',
        )
        .mockResolvedValue({ id: 'new-answer-id' })

      const result = await answerController.createAnswer(mockPayload)

      expect(createSpy).toHaveBeenCalledWith('answers', { type: 'HEURISTIC' })
      expect(result).toEqual({ id: 'new-answer-id' })

      createSpy.mockRestore()
    })

    it('should throw error when create fails', async () => {
      const mockError = new Error('Create failed')
      const mockPayload = {
        toFirestore: jest.fn().mockReturnValue({}),
      }
      const createSpy = jest
        .spyOn(
          Object.getPrototypeOf(Object.getPrototypeOf(answerController)),
          'create',
        )
        .mockRejectedValue(mockError)

      await expect(answerController.createAnswer(mockPayload)).rejects.toThrow(
        mockError,
      )

      createSpy.mockRestore()
    })
  })

  describe('getMyStudyAnswer', () => {
    it('should call getMyStudyAnswer callable and instantiate the response', async () => {
      FirebaseFunctionsController.callHttpsCallableFunction.mockResolvedValue({
        data: {
          id: 'answer-123',
          type: 'USER',
          taskAnswers: {
            'user-123': { userDocId: 'user-123' },
          },
        },
      })

      const result = await answerController.getMyStudyAnswer('study-123')

      expect(
        FirebaseFunctionsController.callHttpsCallableFunction,
      ).toHaveBeenCalledWith('getMyStudyAnswer', { studyId: 'study-123' })
      expect(instantiateStudyAnswerByType).toHaveBeenCalledWith('USER', {
        id: 'answer-123',
        type: 'USER',
        taskAnswers: {
          'user-123': { userDocId: 'user-123' },
        },
      })
      expect(result).toEqual({
        id: 'answer-123',
        type: 'USER',
        taskAnswers: {
          'user-123': { userDocId: 'user-123' },
        },
      })
    })
  })

  describe('updateUserAnswer', () => {
    beforeEach(() => {
      mockGetById.mockClear()
      mockUpdate.mockClear()
    })

    it('should return null if payload is missing required fields', async () => {
      const result1 = await answerController.updateUserAnswer({})
      const result2 = await answerController.updateUserAnswer({
        cooperatorId: '1',
      })
      const result3 = await answerController.updateUserAnswer({
        cooperatorId: '1',
        testDocId: '2',
      })
      expect(result1).toBeNull()
      expect(result2).toBeNull()
      expect(result3).toBeNull()
    })

    it('should return null if user does not exist', async () => {
      mockGetById.mockResolvedValue(null)
      const result = await answerController.updateUserAnswer({
        cooperatorId: 'invalid-id',
        testDocId: 'test-123',
        data: { accessLevel: 1 },
      })
      expect(result).toBeNull()
    })

    it('should return null if user does not have answers for the test yet', async () => {
      mockGetById.mockResolvedValue({
        id: 'user-123',
        myAnswers: {},
      })
      const result = await answerController.updateUserAnswer({
        cooperatorId: 'user-123',
        testDocId: 'test-123',
        data: { accessLevel: 1 },
      })
      expect(result).toBeNull()
    })

    it('should merge data correctly and update only the study membership entry', async () => {
      const mockUserToUpdate = {
        id: 'user-123',
        email: 'collaborator@example.com',
        myAnswers: {
          'test-123': {
            testDocId: 'test-123',
            accessLevel: 0,
            progress: 50,
          },
        },
        toFirestore: jest.fn().mockReturnValue({ myAnswers: 'updated' }),
      }
      mockGetById.mockResolvedValue(mockUserToUpdate)
      mockUpdate.mockResolvedValue(true)

      const payload = {
        cooperatorId: 'user-123',
        testDocId: 'test-123',
        data: { accessLevel: 1, progress: 100 },
      }

      const result = await answerController.updateUserAnswer(payload)

      expect(mockUpdate).toHaveBeenCalledWith('user-123', {
        studyMembershipUpdateId: 'test-123',
        'myAnswers.test-123': {
          testDocId: 'test-123',
          accessLevel: 1,
          progress: 100,
        },
      })
      // The collaborator's profile fields must not ride along on this write.
      expect(mockUserToUpdate.toFirestore).not.toHaveBeenCalled()
      expect(result).toBe(true)
    })
  })

  describe('removeUserAnswer', () => {
    beforeEach(() => {
      mockGetById.mockClear()
      mockUpdate.mockClear()
      // jest.config.js sets resetMocks, so re-arm the module mock here.
      require('firebase/firestore').deleteField.mockReturnValue('DELETE_FIELD')
    })

    it('should delete only the study membership entry', async () => {
      const mockUserToUpdate = {
        id: 'user-123',
        email: 'collaborator@example.com',
        myAnswers: { 'test-123': { testDocId: 'test-123' } },
        toFirestore: jest.fn().mockReturnValue({ myAnswers: 'updated' }),
      }
      mockGetById.mockResolvedValue(mockUserToUpdate)
      mockUpdate.mockResolvedValue(true)

      const result = await answerController.removeUserAnswer({
        cooperatorId: 'user-123',
        testDocId: 'test-123',
      })

      expect(mockUpdate).toHaveBeenCalledWith('user-123', {
        studyMembershipUpdateId: 'test-123',
        'myAnswers.test-123': 'DELETE_FIELD',
      })
      expect(mockUserToUpdate.toFirestore).not.toHaveBeenCalled()
      expect(result).toBe(true)
    })
  })

  describe('updateTaskTranscriptionMeta', () => {
    it('should call update with correct field paths', async () => {
      const updateSpy = jest
        .spyOn(
          Object.getPrototypeOf(Object.getPrototypeOf(answerController)),
          'update',
        )
        .mockResolvedValue()

      await answerController.updateTaskTranscriptionMeta({
        answersDocId: 'answer-123',
        userDocId: 'user-456',
        taskId: 'task-1',
        latestId: 'transcription-789',
      })

      expect(updateSpy).toHaveBeenCalledWith(
        'answers',
        'answer-123',
        expect.objectContaining({
          'taskAnswers.user-456.tasks.task-1.transcriptionDocId':
            'transcription-789',
        }),
      )

      updateSpy.mockRestore()
    })
  })
  describe('setTaskTranscriptionMeta', () => {
    it('should call update with correct field paths', async () => {
      const updateSpy = jest
        .spyOn(
          Object.getPrototypeOf(Object.getPrototypeOf(answerController)),
          'update',
        )
        .mockResolvedValue()

      await answerController.setTaskTranscriptionMeta({
        answersDocId: 'answer-123',
        userDocId: 'user-456',
        taskId: 'task-1',
        transcriptionDocId: 'transcription-789',
      })

      expect(updateSpy).toHaveBeenCalledWith(
        'answers',
        'answer-123',
        expect.objectContaining({
          'taskAnswers.user-456.tasks.task-1.transcriptionDocId':
            'transcription-789',
        }),
      )

      updateSpy.mockRestore()
    })
  })

  describe('updateTaskCompletion', () => {
    it('writes the admin override onto the participant task fields', async () => {
      jest.spyOn(answerController, 'getAnswerById').mockResolvedValue({
        taskAnswers: {
          'user-456': {
            tasks: {
              0: { completed: true, attempted: true },
            },
          },
        },
      })
      const updateSpy = jest
        .spyOn(
          Object.getPrototypeOf(Object.getPrototypeOf(answerController)),
          'update',
        )
        .mockResolvedValue()

      const result = await answerController.updateTaskCompletion({
        answersDocId: 'answer-123',
        userDocId: 'user-456',
        taskId: 0,
        completed: false,
        adminId: 'admin-1',
      })

      expect(result.fields).toMatchObject({
        completed: false,
        attempted: true,
        participantCompleted: true,
        completedOverridden: true,
        completedOverriddenBy: 'admin-1',
      })
      expect(updateSpy).toHaveBeenCalledWith(
        'answers',
        'answer-123',
        expect.objectContaining({
          'taskAnswers.user-456.tasks.0.completed': false,
          'taskAnswers.user-456.tasks.0.participantCompleted': true,
          'taskAnswers.user-456.tasks.0.completedOverridden': true,
        }),
      )

      updateSpy.mockRestore()
    })
  })
})
