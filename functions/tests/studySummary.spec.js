import { jest } from '@jest/globals'

const mockStudies = new Map()
const mockAnswers = new Map()
const mockUsers = new Map()

const snap = (id, data) => ({
  id,
  exists: data !== undefined,
  data: () => data,
})

const mockDb = {
  collection: jest.fn((collectionName) => ({
    doc: jest.fn((id) => {
      if (typeof id !== 'string' || id.trim() === '') {
        throw new Error(
          'Value for argument "documentPath" is not a valid resource path. Path must be a non-empty string.',
        )
      }
      return {
        get: jest.fn(() => {
          if (collectionName === 'tests') {
            return Promise.resolve(snap(id, mockStudies.get(id)))
          }
          if (collectionName === 'answers') {
            return Promise.resolve(snap(id, mockAnswers.get(id)))
          }
          if (collectionName === 'users') {
            return Promise.resolve(snap(id, mockUsers.get(id)))
          }

          throw new Error(`Unexpected collection: ${collectionName}`)
        }),
      }
    }),
  })),
}

jest.unstable_mockModule('../src/core/firebase/f.firebase.js', () => ({
  admin: {
    firestore: jest.fn(() => mockDb),
  },
  functions: {
    onCall: jest.fn((options) => options.handler),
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

const { generateStudySummary } = await import('../src/https/studySummary.js')

const request = (uid, data) => ({
  auth: uid ? { uid } : null,
  data,
})

const userStudy = (overrides = {}) => ({
  testType: 'USER',
  testTitle: 'Checkout Flow',
  testDescription: 'Usability test',
  answersDocId: 'answer-1',
  testAdmin: { userDocId: 'owner' },
  studyRoleMap: { owner: 0 },
  ...overrides,
})

describe('generateStudySummary', () => {
  const originalFetch = global.fetch
  const originalPdfUrl = process.env.LARAVEL_PDF_URL
  let mockFetch

  beforeEach(() => {
    jest.clearAllMocks()
    mockStudies.clear()
    mockAnswers.clear()
    mockUsers.clear()
    process.env.LARAVEL_PDF_URL = 'http://localhost:8000/api'
    mockFetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        arrayBuffer: () =>
          Promise.resolve(new Uint8Array([37, 80, 68, 70]).buffer),
      }),
    )
    global.fetch = mockFetch
  })

  afterAll(() => {
    global.fetch = originalFetch
    if (originalPdfUrl === undefined) {
      delete process.env.LARAVEL_PDF_URL
    } else {
      process.env.LARAVEL_PDF_URL = originalPdfUrl
    }
  })

  it('requires authentication', async () => {
    await expect(
      generateStudySummary(request(null, { studyId: 'study-1' })),
    ).rejects.toThrow(expect.objectContaining({ code: 'unauthenticated' }))
  })

  it('requires studyId', async () => {
    await expect(generateStudySummary(request('owner', {}))).rejects.toThrow(
      expect.objectContaining({ code: 'invalid-argument' }),
    )
  })

  it('throws not-found when study does not exist', async () => {
    await expect(
      generateStudySummary(request('owner', { studyId: 'missing-study' })),
    ).rejects.toThrow(expect.objectContaining({ code: 'not-found' }))
  })

  it('rejects non-USER studies', async () => {
    mockStudies.set('study-1', userStudy({ testType: 'HEURISTIC' }))

    await expect(
      generateStudySummary(request('owner', { studyId: 'study-1' })),
    ).rejects.toThrow(expect.objectContaining({ code: 'failed-precondition' }))
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('denies callers without ADMIN or MANAGER role', async () => {
    mockStudies.set('study-1', userStudy({ studyRoleMap: { participant: 5 } }))
    mockUsers.set('participant', { accessLevel: 5 })

    await expect(
      generateStudySummary(request('participant', { studyId: 'study-1' })),
    ).rejects.toThrow(expect.objectContaining({ code: 'permission-denied' }))
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('throws failed-precondition when study.answersDocId is missing and does not call PDF service', async () => {
    mockStudies.set('study-1', userStudy({ answersDocId: undefined }))

    await expect(
      generateStudySummary(request('owner', { studyId: 'study-1' })),
    ).rejects.toThrow(
      expect.objectContaining({
        code: 'failed-precondition',
        message: 'Study has no answer document',
      }),
    )
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('throws not-found when referenced answer document does not exist and does not call PDF service', async () => {
    mockStudies.set(
      'study-1',
      userStudy({ answersDocId: 'missing-answer-id' }),
    )

    await expect(
      generateStudySummary(request('owner', { studyId: 'study-1' })),
    ).rejects.toThrow(
      expect.objectContaining({
        code: 'not-found',
        message: 'Answer document not found',
      }),
    )
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('generates and returns base64 PDF when study and answer document exist', async () => {
    mockStudies.set('study-1', userStudy())
    mockAnswers.set('answer-1', {
      taskAnswers: {
        user1: { progress: 100 },
      },
    })

    const result = await generateStudySummary(
      request('owner', { studyId: 'study-1' }),
    )

    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(mockFetch).toHaveBeenCalledWith(
      'http://localhost:8000/api/generate-pdf',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    expect(result).toEqual({
      pdf: Buffer.from(new Uint8Array([37, 80, 68, 70])).toString('base64'),
    })
  })
})

