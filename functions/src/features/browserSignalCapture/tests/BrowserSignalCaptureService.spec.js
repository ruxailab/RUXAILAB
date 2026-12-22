import crypto from 'crypto'
import { BrowserSignalCaptureService } from '../service/BrowserSignalCaptureService.js'
import {
  BrowserSignalSession,
  SESSION_STATUS,
} from '../models/BrowserSignalSession.js'

const STUDY_ID = 'study-1'
const ANSWER_ID = 'answers-1'
const UID = 'user-1'
const TOKEN = 'a'.repeat(64)

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex')
}

function buildService(overrides = {}) {
  const sessions = new Map()
  const answerUpdates = []
  const storageWrites = []
  const logCalls = []

  const study = {
    testType: 'USER',
    subType: 'USER',
    answersDocId: ANSWER_ID,
    isPublic: true,
    studyRoleMap: { [UID]: 5 },
    testStructure: {
      userTasks: [{ id: 't0', hasMouseTracking: true }],
    },
  }

  const service = new BrowserSignalCaptureService({
    sessionRepository: {
      async set(studyId, id, session) {
        sessions.set(`${studyId}/${id}`, session)
      },
      async get(studyId, id) {
        return sessions.get(`${studyId}/${id}`) || null
      },
      async findByTokenHash(studyId, tokenHash) {
        for (const [key, session] of sessions.entries()) {
          if (key.startsWith(`${studyId}/`) && session.tokenHash === tokenHash) {
            return session
          }
        }
        return null
      },
      async update(studyId, id, patch) {
        const key = `${studyId}/${id}`
        const current = sessions.get(key)
        sessions.set(key, { ...current, ...patch, id, studyId })
      },
    },
    studyRepository: {
      async get(id) {
        return id === STUDY_ID ? study : null
      },
    },
    answerRepository: {
      async get(id) {
        return id === ANSWER_ID
          ? { taskAnswers: { [UID]: { submitted: false, tasks: {} } } }
          : null
      },
      async update(id, data) {
        answerUpdates.push({ id, data })
      },
    },
    db: {
      async runTransaction(fn) {
        return fn({
          get: async () => ({ exists: false, data: () => null }),
          set: () => {},
          create: () => {
            logCalls.push('create')
          },
        })
      },
      collection: () => ({
        doc: () => ({
          collection: () => ({
            doc: () => ({}),
          }),
        }),
      }),
    },
    FieldValue: { serverTimestamp: () => 'SERVER_TS' },
    storage: {
      bucket: () => ({
        name: 'bucket',
        file: (storagePath) => ({
          save: async (buffer, options) => {
            storageWrites.push({ storagePath, buffer, options })
          },
        }),
      }),
    },
    now: () => 1_700_000_000_000,
    createToken: () => TOKEN,
    createCaptureSessionId: () => 'capture-session-1',
    resolveIngestUrl: () => 'https://example.test/ingestBrowserSignals',
    hashToken,
    ...overrides,
  })

  return { service, sessions, answerUpdates, storageWrites, logCalls, study }
}

describe('BrowserSignalCaptureService', () => {
  const originalSalt = process.env.LOG_ACTOR_HASH_SALT

  beforeAll(() => {
    process.env.LOG_ACTOR_HASH_SALT = 'test-salt'
  })

  afterAll(() => {
    process.env.LOG_ACTOR_HASH_SALT = originalSalt
  })

  it('mints a pending session with hashed token', async () => {
    const { service, sessions } = buildService()
    const result = await service.mint({
      uid: UID,
      input: { studyId: STUDY_ID, answerId: ANSWER_ID, taskIndex: 0 },
    })

    expect(result.token).toBe(TOKEN)
    expect(result.captureSessionId).toBe('capture-session-1')
    expect(result.ingestUrl).toContain('ingestBrowserSignals')

    const stored = sessions.get(`${STUDY_ID}/capture-session-1`)
    expect(stored).toBeInstanceOf(BrowserSignalSession)
    expect(stored.tokenHash).toBe(hashToken(TOKEN))
    expect(stored.status).toBe(SESSION_STATUS.PENDING)
  })

  it('rejects mint when mouse tracking is disabled', async () => {
    const { service } = buildService({
      studyRepository: {
        async get() {
          return {
            testType: 'USER',
            answersDocId: ANSWER_ID,
            isPublic: true,
            studyRoleMap: { [UID]: 5 },
            testStructure: { userTasks: [{ id: 't0', hasMouseTracking: false }] },
          }
        },
      },
    })

    await expect(
      service.mint({
        uid: UID,
        input: { studyId: STUDY_ID, answerId: ANSWER_ID, taskIndex: 0 },
      }),
    ).rejects.toMatchObject({ code: 'failed-precondition' })
  })

  it('ingests ndjson into storage and answer fields', async () => {
    const { service, sessions, answerUpdates, storageWrites } = buildService()
    await service.mint({
      uid: UID,
      input: { studyId: STUDY_ID, answerId: ANSWER_ID, taskIndex: 0 },
    })

    const ndjson = [
      JSON.stringify({
        source: 'meta',
        sessionStartedAt: 10,
        viewport: { w: 1280, h: 720 },
      }),
      JSON.stringify({ ts: 20, source: 'browser', kind: 'click', x: 1, y: 2 }),
    ].join('\n')

    const result = await service.ingest({
      token: TOKEN,
      ndjson,
      outcome: 'completed',
      studyId: STUDY_ID,
      captureSessionId: 'capture-session-1',
    })

    expect(result.status).toBe('completed')
    expect(storageWrites).toHaveLength(1)
    expect(answerUpdates[0].data['taskAnswers.user-1.tasks.0.browserTrackingURL']).toContain(
      'firebasestorage.googleapis.com',
    )
    expect(
      sessions.get(`${STUDY_ID}/capture-session-1`).status,
    ).toBe(SESSION_STATUS.CONSUMED)
  })

  it('records failed outcome without storage write', async () => {
    const { service, sessions, storageWrites } = buildService()
    await service.mint({
      uid: UID,
      input: { studyId: STUDY_ID, answerId: ANSWER_ID, taskIndex: 0 },
    })

    const result = await service.ingest({
      token: TOKEN,
      ndjson: null,
      outcome: 'failed',
      studyId: STUDY_ID,
      captureSessionId: 'capture-session-1',
      eventCount: 3,
    })

    expect(result.status).toBe('failed')
    expect(storageWrites).toHaveLength(0)
    expect(sessions.get(`${STUDY_ID}/capture-session-1`).status).toBe(
      SESSION_STATUS.FAILED,
    )
  })

  it('rejects replay of a consumed session', async () => {
    const { service } = buildService()
    await service.mint({
      uid: UID,
      input: { studyId: STUDY_ID, answerId: ANSWER_ID, taskIndex: 0 },
    })
    await service.ingest({
      token: TOKEN,
      ndjson: `${JSON.stringify({ ts: 1, action: 'click' })}\n`,
      outcome: 'completed',
      studyId: STUDY_ID,
      captureSessionId: 'capture-session-1',
    })

    await expect(
      service.ingest({
        token: TOKEN,
        ndjson: `${JSON.stringify({ ts: 2, action: 'click' })}\n`,
        outcome: 'completed',
        studyId: STUDY_ID,
        captureSessionId: 'capture-session-1',
      }),
    ).rejects.toMatchObject({ code: 'failed-precondition' })
  })
})
