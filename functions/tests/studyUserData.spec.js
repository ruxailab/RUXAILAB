import { jest } from '@jest/globals'

const mockStudies = new Map()
const mockUsers = new Map()
const mockAssessments = []
const deletedMarker = Symbol('delete')

class MockFieldPath {
  constructor(...segments) {
    this.segments = segments
  }
}

const snapshot = (id, data) => ({
  id,
  exists: data !== undefined,
  data: () => data,
})

const documentRef = (collection, id) => ({
  collectionName: collection,
  id,
  get: async () => snapshot(id, mockUsers.get(id)),
})

const mockDb = {
  runTransaction: jest.fn(async (callback) =>
    callback({
      getAll: async (...refs) =>
        refs.map((ref) =>
          Object.assign(
            snapshot(
              ref.id,
              ref.collectionName === 'tests'
                ? mockStudies.get(ref.id)
                : mockUsers.get(ref.id),
            ),
            { ref },
          ),
        ),
      update: (ref, ...updates) => {
        if (ref.collectionName !== 'users' || !mockUsers.has(ref.id)) return
        const user = { ...mockUsers.get(ref.id) }
        if (updates.length === 1 && !updates[0].segments) {
          mockUsers.set(ref.id, { ...user, ...updates[0] })
          return
        }
        for (let index = 0; index < updates.length; index += 2) {
          const fieldPath = updates[index].segments
          const value = updates[index + 1]
          const [field, studyId] = fieldPath
          user[field] = { ...(user[field] || {}) }
          if (value === deletedMarker) {
            delete user[field][studyId]
          } else {
            user[field][studyId] = value
          }
        }
        mockUsers.set(ref.id, user)
      },
      delete: (ref) => {
        if (ref.collectionName === 'tests') mockStudies.delete(ref.id)
      },
    }),
  ),
  collection: jest.fn((name) => {
    if (name === 'assessments') {
      return {
        where: jest.fn((field, operator, value) => ({
          get: async () => ({
            docs: mockAssessments
              .filter(
                (assessment) =>
                  operator === '==' && assessment[field] === value,
              )
              .map((assessment, index) => ({
                id: `assessment-${index}`,
                data: () => assessment,
              })),
          }),
        })),
      }
    }

    return {
      doc: jest.fn((id) => {
        if (name !== 'tests') return documentRef(name, id)
        return {
          ...documentRef(name, id),
          get: async () => snapshot(id, mockStudies.get(id)),
          collection: jest.fn(() => ({
            get: async () => ({ docs: [] }),
          })),
        }
      }),
    }
  }),
}

jest.unstable_mockModule('../src/core/firebase/f.firebase.js', () => ({
  admin: {
    firestore: Object.assign(jest.fn(() => mockDb), {
      FieldPath: MockFieldPath,
      FieldValue: { delete: () => deletedMarker },
    }),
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

const {
  deleteStudyWithCleanup,
  getAccessibilityAssessmentUsers,
  updateStudyMemberAnswer,
} = await import('../src/https/studyUserData.js')

const request = (uid, data) => ({
  auth: uid ? { uid } : null,
  data,
})

describe('study user data callables', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockStudies.clear()
    mockUsers.clear()
    mockAssessments.splice(0)
    mockStudies.set('study-1', {
      testAdmin: { userDocId: 'owner' },
      studyRoleMap: { admin: 0, member: 1 },
    })
    mockUsers.set('owner', { accessLevel: 1 })
    mockUsers.set('admin', { accessLevel: 1 })
    mockUsers.set('member', {
      email: 'member@example.test',
      contactNo: 'private',
      myAnswers: {
        'study-1': { progress: 10, accessLevel: 1 },
        'study-2': { progress: 50 },
      },
    })
  })

  it('updates only a member study answer through admin authorization', async () => {
    await expect(
      updateStudyMemberAnswer(
        request('admin', {
          studyId: 'study-1',
          targetUserId: 'member',
          data: { progress: 75 },
        }),
      ),
    ).resolves.toEqual({ status: 'updated' })
    expect(mockUsers.get('member').myAnswers).toEqual({
      'study-1': { progress: 75, accessLevel: 1 },
      'study-2': { progress: 50 },
    })
    expect(mockUsers.get('member').contactNo).toBe('private')
  })

  it('denies cross-study answer changes by non-admins', async () => {
    await expect(
      updateStudyMemberAnswer(
        request('member', {
          studyId: 'study-1',
          targetUserId: 'owner',
          data: { progress: 100 },
        }),
      ),
    ).rejects.toThrow(expect.objectContaining({ code: 'permission-denied' }))
  })

  it('returns only the emails of users with assessments in the authorized study', async () => {
    mockUsers.set('outsider', { email: 'outsider@example.test' })
    mockAssessments.push(
      { testId: 'study-1', userId: 'member' },
      { testId: 'study-2', userId: 'owner' },
      { testId: 'study-1', userId: 'missing-user' },
      { testId: 'study-1', userId: 'outsider' },
    )

    await expect(
      getAccessibilityAssessmentUsers(request('admin', { studyId: 'study-1' })),
    ).resolves.toEqual({
      users: [{ id: 'member', email: 'member@example.test' }],
    })
  })

  it('denies assessment email lookups by non-admins', async () => {
    await expect(
      getAccessibilityAssessmentUsers(
        request('member', { studyId: 'study-1' }),
      ),
    ).rejects.toThrow(expect.objectContaining({ code: 'permission-denied' }))
  })

  it('deletes an administered study and only its user membership references', async () => {
    mockStudies.set('study-1', {
      testAdmin: { userDocId: 'owner' },
      cooperators: [
        { userDocId: 'member' },
        { userDocId: 'deleted-account' },
      ],
      studyRoleMap: { admin: 0, member: 1 },
    })
    mockUsers.set('member', {
      myTests: { 'study-1': { accessLevel: 1 }, 'study-2': { accessLevel: 1 } },
      myAnswers: { 'study-1': { progress: 10 }, 'study-2': { progress: 50 } },
    })

    await expect(
      deleteStudyWithCleanup(request('admin', { studyId: 'study-1' })),
    ).resolves.toEqual({ status: 'deleted' })
    expect(mockStudies.has('study-1')).toBe(false)
    expect(mockUsers.get('member')).toEqual({
      myTests: { 'study-2': { accessLevel: 1 } },
      myAnswers: { 'study-2': { progress: 50 } },
    })
  })

  it('denies study deletion by a non-administrator', async () => {
    await expect(
      deleteStudyWithCleanup(request('member', { studyId: 'study-1' })),
    ).rejects.toThrow(expect.objectContaining({ code: 'permission-denied' }))
  })
})
