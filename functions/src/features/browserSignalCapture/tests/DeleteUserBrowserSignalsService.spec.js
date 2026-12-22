import { jest } from '@jest/globals'
import { DeleteUserBrowserSignalsService } from '../service/DeleteUserBrowserSignalsService.js'
import {
  BrowserSignalSession,
  SESSION_STATUS,
} from '../models/BrowserSignalSession.js'

const study = {
  id: 'study-1',
  answersDocId: 'answer-1',
  testAdmin: { userDocId: 'owner' },
  studyRoleMap: { owner: 0, manager: 4 },
}

function createSession(overrides = {}) {
  return new BrowserSignalSession({
    id: 'session-1',
    studyId: 'study-1',
    tokenHash: 'hash',
    participantUid: 'user-1',
    answerDocId: 'answer-1',
    taskIndex: 0,
    status: SESSION_STATUS.CONSUMED,
    expiresAt: 2,
    createdAt: 1,
    consumedAt: 2,
    storagePath: 'tests/study-1/user-1/task_0/browser_tracking/session-1.ndjson',
    downloadUrl: 'https://example.test/session-1.ndjson',
    ...overrides,
  })
}

function createService({
  sessions = [createSession()],
  listedFiles = [],
} = {}) {
  const deletedFiles = []
  const sessionRepository = {
    listByParticipant: jest.fn(async () => sessions),
    deleteMany: jest.fn(async (_studyId, ids) => ids.length),
  }
  const storage = {
    bucket: () => ({
      getFiles: async () => [listedFiles],
      file: (path) => ({
        delete: async () => {
          deletedFiles.push(path)
        },
      }),
    }),
  }

  const service = new DeleteUserBrowserSignalsService({
    userRepository: { isSuperAdmin: jest.fn(async () => false) },
    answerRepository: {
      get: jest.fn(async () => ({ studyId: 'study-1' })),
    },
    studyRepository: {
      get: jest.fn(async () => study),
      findByAnswersDocId: jest.fn(),
    },
    sessionRepository,
    storage,
  })

  return { service, sessionRepository, deletedFiles }
}

describe('DeleteUserBrowserSignalsService', () => {
  const input = {
    answersDocId: 'answer-1',
    userDocId: 'user-1',
    studyId: 'study-1',
  }

  it('deletes sessions and storage files for the participant', async () => {
    const orphanPath =
      'tests/study-1/user-1/task_1/browser_tracking/orphan.ndjson'
    const { service, sessionRepository, deletedFiles } = createService({
      listedFiles: [
        { name: orphanPath },
        { name: 'tests/study-1/user-1/task_0/video/keep.webm' },
      ],
    })

    const result = await service.execute({ uid: 'owner', input })

    expect(sessionRepository.listByParticipant).toHaveBeenCalledWith(
      'study-1',
      'user-1',
      'answer-1',
    )
    expect(sessionRepository.deleteMany).toHaveBeenCalledWith('study-1', [
      'session-1',
    ])
    expect(deletedFiles).toEqual(
      expect.arrayContaining([
        'tests/study-1/user-1/task_0/browser_tracking/session-1.ndjson',
        orphanPath,
      ]),
    )
    expect(deletedFiles).not.toContain(
      'tests/study-1/user-1/task_0/video/keep.webm',
    )
    expect(result).toEqual({
      deletedSessionCount: 1,
      deletedFileCount: 2,
      answersDocId: 'answer-1',
      userDocId: 'user-1',
    })
  })

  it('returns zero counts when the participant has no sessions or files', async () => {
    const { service, sessionRepository } = createService({ sessions: [] })

    const result = await service.execute({ uid: 'owner', input })

    expect(sessionRepository.deleteMany).toHaveBeenCalledWith('study-1', [])
    expect(result).toEqual({
      deletedSessionCount: 0,
      deletedFileCount: 0,
      answersDocId: 'answer-1',
      userDocId: 'user-1',
    })
  })

  it('rejects a caller without study access', async () => {
    const { service, sessionRepository } = createService()

    await expect(
      service.execute({ uid: 'stranger', input }),
    ).rejects.toMatchObject({ code: 'permission-denied' })
    expect(sessionRepository.deleteMany).not.toHaveBeenCalled()
  })
})
