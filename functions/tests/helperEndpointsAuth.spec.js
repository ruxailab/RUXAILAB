import { jest } from '@jest/globals'

const mockUsers = new Map()
const mockCollectionGet = jest.fn(async () => ({ docs: [], size: 0 }))
const mockDocUpdate = jest.fn(async () => {})

const snapshot = (id, data) => ({
  id,
  exists: data !== undefined,
  data: () => data,
})

const mockDb = {
  collection: jest.fn((name) => ({
    get: mockCollectionGet,
    doc: jest.fn((id) => ({
      id,
      get: async () =>
        snapshot(id, name === 'users' ? mockUsers.get(id) : undefined),
      update: mockDocUpdate,
    })),
  })),
}

const composeMiddlewares = (middlewares = [], handler) =>
  middlewares.reduceRight(
    (next, middleware) => (request) =>
      middleware(request, () => next(request)),
    handler,
  )

jest.unstable_mockModule('../src/core/firebase/f.firebase.js', () => ({
  getRegion: jest.fn(() => 'europe-west6'),
  admin: {
    firestore: jest.fn(() => mockDb),
  },
  functions: {
    onCall: jest.fn((options) =>
      composeMiddlewares(options.middlewares, options.handler),
    ),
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

const { functions, requireAuth, mapHttpsError } = await import(
  '../src/core/firebase/index.js'
)
const { requireSuperAdmin } = await import('../src/shared/auth/index.js')
const { copyTestStructureToStudy } = await import(
  '../src/helpers/copyTestStructureToStudy.js'
)
const { addSubTypeInUser } = await import('../src/helpers/addSubTypeInUser.js')
const { consertUserTestTypeToSubType } = await import(
  '../src/helpers/convertUserTestTypeToSubType.js'
)

const req = (uid, data = {}) => ({
  auth: uid ? { uid } : null,
  data,
})

describe('requireSuperAdmin middleware', () => {
  const protectedHandler = composeMiddlewares(
    [mapHttpsError(functions, 'Auth failed'), requireAuth, requireSuperAdmin],
    async () => ({ ok: true }),
  )

  beforeEach(() => {
    mockUsers.clear()
    jest.clearAllMocks()
  })

  it('rejects unauthenticated requests with unauthenticated', async () => {
    await expect(protectedHandler(req(null))).rejects.toMatchObject({
      code: 'unauthenticated',
    })
  })

  it('rejects non-super-admin users with permission-denied', async () => {
    mockUsers.set('user-1', { accessLevel: 1 })

    await expect(protectedHandler(req('user-1'))).rejects.toMatchObject({
      code: 'permission-denied',
    })
  })

  it('allows super-admin users through', async () => {
    mockUsers.set('admin-1', { accessLevel: 0 })

    await expect(protectedHandler(req('admin-1'))).resolves.toEqual({
      ok: true,
    })
  })
})

describe('helper endpoints super-admin enforcement', () => {
  beforeEach(() => {
    mockUsers.clear()
    mockUsers.set('user-1', { accessLevel: 1 })
    jest.clearAllMocks()
  })

  it('copyTestStructureToStudy rejects non-super-admin', async () => {
    await expect(
      copyTestStructureToStudy(
        req('user-1', { sourceStudyId: 'src', targetStudyId: 'dst' }),
      ),
    ).rejects.toMatchObject({ code: 'permission-denied' })
    expect(mockDocUpdate).not.toHaveBeenCalled()
  })

  it('addSubTypeInUser rejects non-super-admin', async () => {
    await expect(addSubTypeInUser(req('user-1'))).rejects.toMatchObject({
      code: 'permission-denied',
    })
    expect(mockCollectionGet).not.toHaveBeenCalled()
  })

  it('consertUserTestTypeToSubType rejects non-super-admin', async () => {
    await expect(
      consertUserTestTypeToSubType(req('user-1')),
    ).rejects.toMatchObject({
      code: 'permission-denied',
    })
    expect(mockCollectionGet).not.toHaveBeenCalled()
  })
})
