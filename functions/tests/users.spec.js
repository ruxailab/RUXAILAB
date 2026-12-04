import { jest } from '@jest/globals'

const mockExecute = jest.fn()
const mockFirestore = jest.fn()
const mockStorage = jest.fn()
const mockAuth = jest.fn()
const mockOnCall = jest.fn(({ handler, middlewares = [] }) =>
  middlewares.reduceRight(
    (next, middleware) => (request) => middleware(request, () => next(request)),
    handler,
  ),
)
const mockPassThrough = jest.fn((request, next) => next(request))
const mockValidateRequest = jest.fn(() => mockPassThrough)
const mockMapHttpsError = jest.fn(() => mockPassThrough)
const mockFunctions = {
  onCall: mockOnCall,
  https: {
    HttpsError: class HttpsError extends Error {
      constructor(code, message) {
        super(message)
        this.code = code
      }
    },
  },
}

jest.unstable_mockModule('../src/core/firebase/index.js', () => ({
  admin: {
    firestore: mockFirestore,
    storage: mockStorage,
    auth: mockAuth,
  },
  functions: mockFunctions,
  requireAuth: mockPassThrough,
  validateRequest: mockValidateRequest,
  mapHttpsError: mockMapHttpsError,
}))

const userRepository = {}
const studyRepository = {}
const answerRepository = {}
const storageRepository = {}
const authRepository = {}
const db = {}
const storage = {}
const auth = {}

const MockFirestoreUserRepository = jest.fn(() => userRepository)
const MockFirestoreStudyRepository = jest.fn(() => studyRepository)
const MockFirestoreAnswerRepository = jest.fn(() => answerRepository)
const MockUserStorageRepository = jest.fn(() => storageRepository)
const MockUserAuthRepository = jest.fn(() => authRepository)
const MockDeleteUserService = jest.fn(() => ({ execute: mockExecute }))

jest.unstable_mockModule('../src/shared/repositories/index.js', () => ({
  FirestoreUserRepository: MockFirestoreUserRepository,
  FirestoreStudyRepository: MockFirestoreStudyRepository,
  FirestoreAnswerRepository: MockFirestoreAnswerRepository,
}))

jest.unstable_mockModule(
  '../src/features/users/repositories/UserStorageRepository.js',
  () => ({ UserStorageRepository: MockUserStorageRepository }),
)
jest.unstable_mockModule(
  '../src/features/users/repositories/UserAuthRepository.js',
  () => ({ UserAuthRepository: MockUserAuthRepository }),
)
jest.unstable_mockModule(
  '../src/features/users/service/DeleteUserService.js',
  () => ({ DeleteUserService: MockDeleteUserService }),
)

const { deleteAuth } = await import('../src/features/users/interface/deleteAuth.js')

describe('deleteAuth callable', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockFirestore.mockReturnValue(db)
    mockStorage.mockReturnValue(storage)
    mockAuth.mockReturnValue(auth)
    mockExecute.mockResolvedValue('User deleted successfully.')
  })

  it('wires repositories and delegates deletion to the service', async () => {
    const request = {
      auth: { uid: 'admin-1' },
      data: { userId: 'target-1' },
    }

    await expect(deleteAuth(request)).resolves.toBe(
      'User deleted successfully.',
    )

    expect(mockFirestore).toHaveBeenCalledTimes(1)
    expect(MockFirestoreUserRepository).toHaveBeenCalledWith(db)
    expect(MockFirestoreStudyRepository).toHaveBeenCalledWith(db)
    expect(MockFirestoreAnswerRepository).toHaveBeenCalledWith(db)
    expect(MockUserStorageRepository).toHaveBeenCalledWith(storage)
    expect(MockUserAuthRepository).toHaveBeenCalledWith(auth)
    expect(MockDeleteUserService).toHaveBeenCalledWith({
      userRepository,
      studyRepository,
      answerRepository,
      storageRepository,
      authRepository,
    })
    expect(mockExecute).toHaveBeenCalledWith({
      uid: 'admin-1',
      input: { userId: 'target-1' },
    })
    expect(mockPassThrough).toHaveBeenCalledTimes(3)
  })
})
