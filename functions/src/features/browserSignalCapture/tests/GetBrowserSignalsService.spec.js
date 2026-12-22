import { GetBrowserSignalsService } from '../service/GetBrowserSignalsService.js'

const STUDY_ID = 'study-1'
const ANSWER_ID = 'answers-1'
const RESEARCHER = 'researcher-1'
const USER = 'user-1'
const STORAGE_PATH =
  'tests/study-1/user-1/task_0/browser_tracking/session-1.ndjson'

const NDJSON = [
  JSON.stringify({
    source: 'meta',
    sessionStartedAt: 1000,
    viewport: { w: 1024, h: 768 },
  }),
  JSON.stringify({ ts: 1100, action: 'click', x: 12, y: 34 }),
  JSON.stringify({ ts: 1500, action: 'mousemove', x: 56, y: 78 }),
].join('\n')

function buildService({ role = 0, superAdmin = false } = {}) {
  const study = {
    id: STUDY_ID,
    testType: 'USER',
    subType: 'USER',
    answersDocId: ANSWER_ID,
    studyRoleMap: { [RESEARCHER]: role },
  }

  return new GetBrowserSignalsService({
    userRepository: {
      async isSuperAdmin(uid) {
        return uid === RESEARCHER && superAdmin
      },
    },
    answerRepository: {
      async get(id) {
        return id === ANSWER_ID ? { studyId: STUDY_ID } : null
      },
    },
    studyRepository: {
      async get(id) {
        return id === STUDY_ID ? study : null
      },
      async findByAnswersDocId() {
        return study
      },
    },
    sessionRepository: {
      async listByParticipant(studyId, participantUid, answerDocId) {
        return [
          {
            id: 'session-1',
            studyId,
            participantUid,
            answerDocId,
            taskIndex: 0,
            storagePath: STORAGE_PATH,
            consumedAt: 2000,
          },
          {
            id: 'session-2',
            studyId,
            participantUid,
            answerDocId,
            taskIndex: 0,
            storagePath: null,
            consumedAt: 3000,
          },
        ]
      },
    },
    storageRepository: {
      async readText(path) {
        return path === STORAGE_PATH ? NDJSON : ''
      },
    },
  })
}

const input = {
  answersDocId: ANSWER_ID,
  userDocId: USER,
  taskIndex: 0,
}

describe('GetBrowserSignalsService', () => {
  it('returns parsed signals for a researcher', async () => {
    const result = await buildService().execute({ uid: RESEARCHER, input })

    expect(result.taskIndex).toBe(0)
    expect(result.storagePath).toBe(STORAGE_PATH)
    expect(result.summary).toMatchObject({
      eventCount: 2,
      clickCount: 1,
      moveCount: 1,
      durationMs: 500,
      viewport: { w: 1024, h: 768 },
    })
    expect(result.heatmap).toHaveLength(2)
    expect(result.timeline).toEqual([{ tMs: 0, clicks: 1, moves: 1 }])
  })

  it('allows super-admin access', async () => {
    const result = await buildService({ role: 5, superAdmin: true }).execute({
      uid: RESEARCHER,
      input,
    })
    expect(result.summary.eventCount).toBe(2)
  })

  it('allows a study participant with the USER role', async () => {
    const result = await buildService({ role: 5 }).execute({
      uid: RESEARCHER,
      input,
    })
    expect(result.summary.eventCount).toBe(2)
  })

  it('denies a user without a study role', async () => {
    const service = buildService({ role: null })
    // No role mapping for the actor.
    service.studyRepository.get = async () => ({
      id: STUDY_ID,
      testType: 'USER',
      subType: 'USER',
      answersDocId: ANSWER_ID,
      studyRoleMap: {},
    })
    service.studyRepository.findByAnswersDocId = async () => null
    await expect(service.execute({ uid: RESEARCHER, input })).rejects.toMatchObject(
      { code: 'permission-denied' },
    )
  })

  it('rejects an invalid taskIndex', async () => {
    await expect(
      buildService().execute({ uid: RESEARCHER, input: { ...input, taskIndex: -1 } }),
    ).rejects.toMatchObject({ code: 'invalid-argument' })
  })

  it('fails when no consumed capture exists for the task', async () => {
    await expect(
      buildService().execute({
        uid: RESEARCHER,
        input: { ...input, taskIndex: 3 },
      }),
    ).rejects.toMatchObject({ code: 'not-found' })
  })
})
