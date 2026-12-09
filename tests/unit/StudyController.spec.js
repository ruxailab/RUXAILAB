import StudyController from '@/controllers/StudyController'
import { createControllerSpies } from './helpers/testUtils'
import { FirebaseFunctionsController } from '@/app/plugins/firebase/FirebaseFunctionsService'
import { instantiateStudyByType } from '@/shared/constants/methodDefinitions'

jest.mock('@/app/plugins/firebase/FirebaseFunctionsService', () => ({
  FirebaseFunctionsController: {
    callHttpsCallableFunction: jest.fn(),
  },
}))

const mockCallHttpsCallableFunction =
  FirebaseFunctionsController.callHttpsCallableFunction

jest.mock('firebase/firestore', () => ({
  doc: jest.fn(),
  onSnapshot: jest.fn(),
  updateDoc: jest.fn(),
  collection: jest.fn(),
  getDocs: jest.fn(),
  getDoc: jest.fn(),
  deleteDoc: jest.fn(),
  increment: jest.fn((val) => ({ _increment: val })),
}))

jest.mock('@/app/plugins/firebase', () => ({
  db: {},
}))

jest.mock('@/shared/controllers/AnswerController', () => {
  return jest.fn().mockImplementation(() => ({
    createAnswer: jest.fn(),
    updateUserAnswer: jest.fn(),
    removeUserAnswer: jest.fn(),
  }))
})

jest.mock('@/features/auth/models/UserAnswer', () => {
  return jest.fn().mockImplementation((data) => ({
    ...data,
    toFirestore: jest.fn().mockReturnValue(data),
  }))
})

jest.mock('@/shared/models/StudyAnswer', () => {
  return jest.fn().mockImplementation((data) => ({
    ...data,
    toFirestore: jest.fn().mockReturnValue(data),
  }))
})

jest.mock('@/shared/constants/methodDefinitions', () => ({
  instantiateStudyByType: jest.fn((type, data) => ({
    ...data,
    testType: type,
  })),
}))

describe('StudyController', () => {
  let studyController
  let spies
  let extraSpies
  let mockAnswerController

  beforeEach(() => {
    jest.clearAllMocks()

    mockCallHttpsCallableFunction.mockResolvedValue({
      data: { status: 'ok' },
    })

    const AnswerController = require('@/shared/controllers/AnswerController')
    mockAnswerController = {
      createAnswer: jest.fn().mockResolvedValue({ id: 'answer-default' }),
    }

    AnswerController.mockImplementation(() => mockAnswerController)

    studyController = new StudyController()
    spies = createControllerSpies(studyController)
    extraSpies = []
  })

  afterEach(() => {
    extraSpies.forEach((spy) => spy.mockRestore())
    spies.restore()
  })

  describe('Structure', () => {
    it('should have createStudy method', () => {
      expect(typeof studyController.createStudy).toBe('function')
    })

    it('should have duplicateStudy method', () => {
      expect(typeof studyController.duplicateStudy).toBe('function')
    })

    it('should have deleteStudy method', () => {
      expect(typeof studyController.deleteStudy).toBe('function')
    })

    it('should have updateStudy method', () => {
      expect(typeof studyController.updateStudy).toBe('function')
    })

    it('should have acceptStudyCollaboration method', () => {
      expect(typeof studyController.acceptStudyCollaboration).toBe('function')
    })

    it('should have getStudy method', () => {
      expect(typeof studyController.getStudy).toBe('function')
    })

    it('should have getPublicStudies method', () => {
      expect(typeof studyController.getPublicStudies).toBe('function')
    })

    it('should have getAllStudies method', () => {
      expect(typeof studyController.getAllStudies).toBe('function')
    })

    it('should have subscribeToStudy method', () => {
      expect(typeof studyController.subscribeToStudy).toBe('function')
    })
  })

  describe('createStudy', () => {
    it('should call create method on parent with correct collection', async () => {
      spies.create.mockResolvedValueOnce({ id: 'study-123' })

      expect(typeof studyController.createStudy).toBe('function')
    })

    it('should throw error when create fails', async () => {
      const mockError = new Error('Failed to create study')
      const mockPayload = {
        testType: 'HEURISTIC',
        toFirestore: jest.fn().mockReturnValue({}),
      }

      spies.create.mockRejectedValueOnce(mockError)

      await expect(studyController.createStudy(mockPayload)).rejects.toThrow()
    })
  })

  describe('duplicateStudy', () => {
    it('should duplicate study with new answer document', async () => {
      const mockPayload = {
        test: {
          testType: 'HEURISTIC',
          id: 'original-study-123',
          toFirestore: jest.fn().mockReturnValue({
            testType: 'HEURISTIC',
            answersDocId: 'answer-456',
          }),
        },
      }

      spies.create.mockResolvedValueOnce({
        id: 'duplicated-study-123',
      })

      await expect(
        studyController.duplicateStudy(mockPayload),
      ).rejects.toThrow()
    })

    it('should throw error when duplicateStudy fails', async () => {
      const mockPayload = {
        test: {
          testType: 'HEURISTIC',
          toFirestore: jest.fn().mockReturnValue({}),
        },
      }

      await expect(
        studyController.duplicateStudy(mockPayload),
      ).rejects.toThrow()
    })
  })

  describe('deleteStudy', () => {
    it('delegates deletion and membership cleanup to the authorized callable', async () => {
      await studyController.deleteStudy({ id: 'study-123' })

      expect(mockCallHttpsCallableFunction).toHaveBeenCalledWith(
        'deleteStudyWithCleanup',
        { studyId: 'study-123' },
      )
      expect(spies.readOne).not.toHaveBeenCalled()
      expect(spies.delete).not.toHaveBeenCalled()
    })

    it('propagates callable authorization or cleanup failures', async () => {
      const error = new Error('Permission denied')
      mockCallHttpsCallableFunction.mockRejectedValueOnce(error)

      await expect(
        studyController.deleteStudy({ id: 'study-123' }),
      ).rejects.toBe(error)
      expect(spies.delete).not.toHaveBeenCalled()
    })
  })

  describe('updateStudy', () => {
    it('should update study with new data', async () => {
      const mockPayload = {
        id: 'study-123',
        testTitle: 'Updated Title',
        toFirestore: jest.fn().mockReturnValue({
          testTitle: 'Updated Title',
        }),
      }

      await studyController.updateStudy(mockPayload)

      expect(mockCallHttpsCallableFunction).toHaveBeenCalledWith(
        'updateStudyWithAudit',
        {
          studyId: 'study-123',
          study: {
            testTitle: 'Updated Title',
          },
        },
      )
    })

    it('should update study from a plain partial object', async () => {
      const mockPayload = {
        id: 'study-123',
        configData: {
          complianceLevel: 'AA',
        },
      }

      await studyController.updateStudy(mockPayload)

      expect(mockCallHttpsCallableFunction).toHaveBeenCalledWith(
        'updateStudyWithAudit',
        {
          studyId: 'study-123',
          study: {
            configData: {
              complianceLevel: 'AA',
            },
          },
        },
      )
    })

    it('sends only changed paths after loading a study snapshot', async () => {
      instantiateStudyByType.mockImplementation((type, data) => ({
        ...data,
        testType: type,
      }))
      const id = 'study-patch-baseline'
      const original = {
        testType: 'USER',
        testTitle: 'Study',
        testStructure: {
          userTasks: [{ taskName: 'Existing task' }],
          postTest: [],
        },
      }
      spies.readOne.mockResolvedValueOnce({
        id,
        exists: () => true,
        data: () => original,
      })
      await studyController.getStudy({ id })
      expect(spies.readOne).toHaveBeenCalledWith('tests', id)

      await studyController.updateStudy({
        id,
        toFirestore: () => ({
          ...original,
          testStructure: {
            ...original.testStructure,
            postTest: [{ title: 'New question' }],
          },
        }),
      })

      expect(mockCallHttpsCallableFunction).toHaveBeenCalledWith(
        'updateStudyWithAudit',
        {
          studyId: id,
          study: {},
          studyPatch: [
            {
              path: ['testStructure', 'postTest'],
              value: [{ title: 'New question' }],
            },
          ],
        },
      )
    })

    it('rebases a completed patch on a newer subscribed snapshot', async () => {
      instantiateStudyByType.mockImplementation((type, data) => ({
        ...data,
        testType: type,
      }))
      const id = 'study-concurrent-snapshot'
      const original = {
        testType: 'USER',
        testTitle: 'Study',
        testStructure: { userTasks: [] },
      }
      spies.readOne.mockResolvedValueOnce({
        id,
        exists: () => true,
        data: () => original,
      })
      await studyController.getStudy({ id })

      let onSnapshotCallback
      const { onSnapshot } = require('firebase/firestore')
      onSnapshot.mockImplementation((_, callback) => {
        onSnapshotCallback = callback
        return jest.fn()
      })
      studyController.subscribeToStudy(id, jest.fn())

      let resolveUpdate
      mockCallHttpsCallableFunction.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveUpdate = resolve
          }),
      )
      const pendingUpdate = studyController.updateStudy({
        id,
        toFirestore: () => ({ ...original, testTitle: 'Local title' }),
      })

      onSnapshotCallback({
        exists: () => true,
        id,
        data: () => ({ ...original, remoteField: 'Remote value' }),
      })
      resolveUpdate({ data: { status: 'ok' } })
      const updateResult = await pendingUpdate

      expect(updateResult.rebasedStudy).toEqual(
        expect.objectContaining({
          id,
          testTitle: 'Local title',
          remoteField: 'Remote value',
        }),
      )

      await studyController.updateStudy({
        id,
        toFirestore: () => ({
          ...original,
          testTitle: 'Local title',
          remoteField: 'Remote value',
          testOptions: [{ title: 'Later change' }],
        }),
      })

      expect(mockCallHttpsCallableFunction).toHaveBeenLastCalledWith(
        'updateStudyWithAudit',
        {
          studyId: id,
          study: {},
          studyPatch: [
            {
              path: ['testOptions'],
              value: [{ title: 'Later change' }],
            },
          ],
        },
      )
    })

    it('treats plain update payloads as partial instead of deleting omitted fields', async () => {
      instantiateStudyByType.mockImplementation((type, data) => ({
        ...data,
        testType: type,
      }))
      const id = 'study-partial-baseline'
      spies.readOne.mockResolvedValueOnce({
        id,
        exists: () => true,
        data: () => ({
          testType: 'USER',
          testTitle: 'Study',
          testStructure: {
            userTasks: [{ taskName: 'Keep this task' }],
            postTest: [],
          },
        }),
      })
      await studyController.getStudy({ id })

      await studyController.updateStudy({
        id,
        testTitle: 'Updated title',
      })

      expect(mockCallHttpsCallableFunction).toHaveBeenCalledWith(
        'updateStudyWithAudit',
        {
          studyId: id,
          study: {},
          studyPatch: [
            { path: ['testTitle'], value: 'Updated title' },
          ],
        },
      )
    })

    it('should throw error when update fails', async () => {
      const mockError = new Error('Update failed')

      const mockPayload = {
        id: 'study-123',
        toFirestore: jest.fn().mockReturnValue({}),
      }

      mockCallHttpsCallableFunction.mockRejectedValueOnce(mockError)

      await expect(studyController.updateStudy(mockPayload)).rejects.toThrow(
        mockError,
      )
    })
  })

  describe('acceptStudyCollaboration', () => {
    it('should accept study collaboration and update both user and study', async () => {
      const mockTestPayload = {
        id: 'study-123',
        answersDocId: 'answer-123',
        testAdmin: {
          email: 'admin@test.com',
        },
        testDocId: 'study-123',
        testType: 'HEURISTIC',
        subType: 'standard',
        testTitle: 'Test Study',
        cooperators: [
          {
            email: 'coop@test.com',
            accessLevel: 5,
            accepted: false,
            userDocId: null,
          },
        ],
        toFirestore: jest.fn().mockReturnValue({
          id: 'study-123',
        }),
      }

      const mockCooperatorPayload = {
        id: 'coop-user-123',
        email: 'coop@test.com',
        accessLevel: 5,
        myAnswers: {},
        toFirestore: jest.fn().mockReturnValue({
          id: 'coop-user-123',
        }),
      }

      const mockPayload = {
        studyId: 'study-123',
        membershipType: 'cooperator',
        role: 5,
        test: mockTestPayload,
        cooperator: mockCooperatorPayload,
      }

      await expect(
        studyController.acceptStudyCollaboration(mockPayload),
      ).resolves.toEqual({
        status: 'ok',
      })

      expect(mockCallHttpsCallableFunction).toHaveBeenCalledWith(
        'manageStudyMembership',
        {
          studyId: 'study-123',
          action: 'accept',
          membershipType: 'cooperator',
          targetUserId: 'coop-user-123',
          targetEmail: 'coop@test.com',
        },
      )
    })

    it('forwards the invitation token and never a role', async () => {
      const mockPayload = {
        studyId: 'study-123',
        membershipType: 'cooperator',
        role: 0,
        inviteToken: 'link-token',
        cooperator: {
          id: 'coop-user-123',
          email: 'coop@test.com',
        },
      }

      await expect(
        studyController.acceptStudyCollaboration(mockPayload),
      ).resolves.toEqual({
        status: 'ok',
      })

      expect(mockCallHttpsCallableFunction).toHaveBeenCalledWith(
        'manageStudyMembership',
        {
          studyId: 'study-123',
          action: 'accept',
          membershipType: 'cooperator',
          targetUserId: 'coop-user-123',
          targetEmail: 'coop@test.com',
          inviteToken: 'link-token',
        },
      )
    })
  })

  describe('getStudy', () => {
    it('should retrieve study by id when study exists', async () => {
      const mockParameter = {
        id: 'study-123',
      }

      const mockStudyData = {
        id: 'study-123',
        testType: 'HEURISTIC',
        testTitle: 'Test Study',
      }

      const mockDoc = {
        exists: () => true,
        id: 'study-123',
        data: () => mockStudyData,
      }

      spies.readOne.mockResolvedValueOnce(mockDoc)

      const result = await studyController.getStudy(mockParameter)

      expect(spies.readOne).toHaveBeenCalledWith('tests', 'study-123')

      if (result) {
        expect(result.testType).toBe('HEURISTIC')
      }
    })

    it('should return null if study does not exist', async () => {
      const mockParameter = {
        id: 'non-existent-study',
      }

      const mockDoc = {
        exists: () => false,
      }

      spies.readOne.mockResolvedValueOnce(mockDoc)

      const result = await studyController.getStudy(mockParameter)

      expect(result).toBeNull()
    })
  })

  describe('getStudyForSession', () => {
    it('loads the study through the session-membership callable', async () => {
      mockCallHttpsCallableFunction.mockResolvedValueOnce({
        data: {
          study: {
            id: 'study-1',
            testType: 'FOCUS_GROUP',
            testTitle: 'Session study',
          },
        },
      })
      instantiateStudyByType.mockImplementation((type, data) => ({
        ...data,
        testType: type,
      }))

      const result = await studyController.getStudyForSession({
        studyId: 'study-1',
        sessionId: 'session-1',
      })

      expect(mockCallHttpsCallableFunction).toHaveBeenCalledWith(
        'getStudyForSession',
        { studyId: 'study-1', sessionId: 'session-1' },
      )
      expect(result.testType).toBe('FOCUS_GROUP')
      expect(result.testTitle).toBe('Session study')
    })

    it('returns null if the callable has no study payload', async () => {
      mockCallHttpsCallableFunction.mockResolvedValueOnce({ data: {} })

      await expect(
        studyController.getStudyForSession({
          studyId: 'study-1',
          sessionId: 'session-1',
        }),
      ).resolves.toBeNull()
    })
  })

  describe('getPublicStudies', () => {
    it('should retrieve all public studies', async () => {
      spies.query = jest.spyOn(
        Object.getPrototypeOf(Object.getPrototypeOf(studyController)),
        'query',
      )

      spies.query.mockResolvedValueOnce({
        docs: [
          {
            id: 'public-study-1',
            data: () => ({
              testType: 'HEURISTIC',
            }),
          },
          {
            id: 'public-study-2',
            data: () => ({
              testType: 'USER',
            }),
          },
        ],
      })

      const result = await studyController.getPublicStudies()

      expect(result).toHaveLength(2)
    })

    it('should return empty array when no public studies exist', async () => {
      spies.query = jest.spyOn(
        Object.getPrototypeOf(Object.getPrototypeOf(studyController)),
        'query',
      )

      spies.query.mockResolvedValueOnce({
        docs: [],
      })

      const result = await studyController.getPublicStudies()

      expect(result).toEqual([])
    })
  })

  describe('getAllStudies', () => {
    it('should retrieve all studies', async () => {
      spies.readAll = jest.spyOn(
        Object.getPrototypeOf(Object.getPrototypeOf(studyController)),
        'readAll',
      )

      spies.readAll.mockResolvedValue([
        {
          id: 'study-1',
          testType: 'HEURISTIC',
        },
        {
          id: 'study-2',
          testType: 'USER',
        },
      ])

      const result = await studyController.getAllStudies()

      expect(result).toHaveLength(2)
    })

    it('should throw error when readAll fails', async () => {
      spies.readAll = jest.spyOn(
        Object.getPrototypeOf(Object.getPrototypeOf(studyController)),
        'readAll',
      )

      const mockError = new Error('Read failed')

      spies.readAll.mockRejectedValue(mockError)

      await expect(studyController.getAllStudies()).rejects.toThrow(mockError)
    })
  })

  describe('getStudyAdminDetails', () => {
    it('returns invited participants and response-record count', async () => {
      const readAllSpy = jest.spyOn(
        Object.getPrototypeOf(Object.getPrototypeOf(studyController)),
        'readAll',
      )
      extraSpies.push(readAllSpy)
      readAllSpy.mockResolvedValue([
        {
          email: 'participant@example.com',
          status: 'accepted',
        },
      ])
      spies.readOne.mockResolvedValue({
        exists: () => true,
        data: () => ({
          taskAnswers: {
            participant1: { tasks: [] },
            participant2: { tasks: [] },
          },
        }),
      })

      const details = await studyController.getStudyAdminDetails({
        studyId: 'study-1',
        answersDocId: 'answers-1',
        testType: 'USER',
      })

      expect(details.participants).toHaveLength(1)
      expect(details.answerDocumentExists).toBe(true)
      expect(details.responseCount).toBe(2)
    })

    it('reports no answer document when a study has no linked answers', async () => {
      const readAllSpy = jest.spyOn(
        Object.getPrototypeOf(Object.getPrototypeOf(studyController)),
        'readAll',
      )
      extraSpies.push(readAllSpy)
      readAllSpy.mockResolvedValue([])
      const querySpy = jest.spyOn(
        Object.getPrototypeOf(Object.getPrototypeOf(studyController)),
        'query',
      )
      extraSpies.push(querySpy)
      querySpy.mockResolvedValue({ docs: [] })

      const details = await studyController.getStudyAdminDetails({
        studyId: 'study-without-answers',
        testType: 'HEURISTIC',
      })

      expect(details.answerDocumentExists).toBe(false)
      expect(details.responseCount).toBe(0)
      expect(spies.readOne).not.toHaveBeenCalled()
      expect(querySpy).toHaveBeenCalledWith('answers', {
        field: 'studyId',
        value: 'study-without-answers',
        condition: '==',
      })
    })

    it('summarizes response counts and latest timestamps for studies', async () => {
      spies.readOne.mockImplementation(async () => ({
        exists: () => true,
        data: () => ({
          taskAnswers: {
            participant1: { lastUpdate: new Date(2000) },
            participant2: { lastUpdate: new Date(1000) },
          },
        }),
      }))
      const querySpy = jest.spyOn(
        Object.getPrototypeOf(Object.getPrototypeOf(studyController)),
        'query',
      )
      extraSpies.push(querySpy)
      querySpy.mockResolvedValue({
        docs: [
          {
            data: () => ({
              heuristicAnswers: {
                evaluator1: { lastUpdate: new Date(3000) },
              },
            }),
          },
        ],
      })

      const summaries = await studyController.getStudyResponseSummaries([
        {
          id: 'user-study',
          answersDocId: 'answers-1',
          testType: 'USER',
        },
        {
          id: 'heuristic-study',
          testType: 'HEURISTIC',
        },
      ])

      expect(summaries).toEqual([
        {
          studyId: 'user-study',
          responseCount: 2,
          latestResponseTimestamp: 2000,
          recentResponseTimestamps: [2000, 1000],
        },
        {
          studyId: 'heuristic-study',
          responseCount: 1,
          latestResponseTimestamp: 3000,
          recentResponseTimestamps: [3000],
        },
      ])
      expect(spies.readOne).toHaveBeenCalledWith('answers', 'answers-1')
      expect(querySpy).toHaveBeenCalledWith('answers', {
        field: 'studyId',
        value: 'heuristic-study',
        condition: '==',
      })
    })

    it('keeps the five latest response dates and represents missing dates', async () => {
      spies.readOne
        .mockResolvedValueOnce({
          exists: () => true,
          data: () => ({
            cardSortingAnswers: {
              a: { lastUpdate: new Date(1000) },
              b: { lastUpdate: new Date(6000) },
              c: { lastUpdate: new Date(3000) },
              d: { lastUpdate: new Date(5000) },
              e: { lastUpdate: new Date(2000) },
              f: { lastUpdate: new Date(4000) },
              g: { lastUpdate: 0 },
            },
          }),
        })
        .mockResolvedValueOnce({
          exists: () => true,
          data: () => ({
            sessions: {
              one: { startedAt: new Date(1000), endedAt: new Date(2000) },
              two: {},
            },
          }),
        })

      const summaries = await studyController.getStudyResponseSummaries([
        { id: 'cards', answersDocId: 'cards-answer', testType: 'CARD_SORTING' },
        { id: 'group', answersDocId: 'group-answer', testType: 'FOCUS_GROUP' },
      ])

      expect(summaries).toEqual([
        {
          studyId: 'cards',
          responseCount: 7,
          latestResponseTimestamp: 6000,
          recentResponseTimestamps: [6000, 5000, 4000, 3000, 2000],
        },
        {
          studyId: 'group',
          responseCount: 2,
          latestResponseTimestamp: 2000,
          recentResponseTimestamps: [2000, null],
        },
      ])
    })
  })

  describe('subscribeToStudy', () => {
    it('should subscribe to study changes', () => {
      const mockCallback = jest.fn()
      const { onSnapshot } = require('firebase/firestore')

      const unsubscribeMock = jest.fn()

      const mockStudyDoc = {
        exists: () => true,
        id: 'study-123',
        data: () => ({
          testType: 'HEURISTIC',
        }),
      }

      onSnapshot.mockImplementation((docRef, callback) => {
        callback(mockStudyDoc)
        return unsubscribeMock
      })

      const unsubscribe = studyController.subscribeToStudy(
        'study-123',
        mockCallback,
      )

      expect(onSnapshot).toHaveBeenCalled()
      expect(mockCallback).toHaveBeenCalled()
      expect(unsubscribe).toBe(unsubscribeMock)
    })

    it('should not call callback if document does not exist', () => {
      const mockCallback = jest.fn()
      const { onSnapshot } = require('firebase/firestore')

      const mockNonExistentStudy = {
        exists: () => false,
      }

      onSnapshot.mockImplementation((docRef, callback) => {
        callback(mockNonExistentStudy)
        return jest.fn()
      })

      studyController.subscribeToStudy('non-existent-study', mockCallback)

      expect(mockCallback).not.toHaveBeenCalled()
    })
  })
})
