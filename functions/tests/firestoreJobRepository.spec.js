import { jest } from '@jest/globals'
import { FirestoreJobRepository } from '../src/core/repositories/FirestoreJobRepository.js'

describe('FirestoreJobRepository.listByStudyAndType', () => {
  it('filters jobs by study and type and keeps their ids', async () => {
    const filters = []
    const query = {
      where: jest.fn((field, op, value) => {
        filters.push([field, op, value])
        return query
      }),
      get: jest.fn(async () => ({
        docs: [
          { id: 'job-1', data: () => ({ status: 'queued', userDocId: null }) },
          { id: 'job-2', data: () => ({ status: 'done', userDocId: 'user-a' }) },
        ],
      })),
    }
    const db = {
      collection: jest.fn(() => ({ where: query.where })),
    }

    const jobs = await new FirestoreJobRepository(db).listByStudyAndType(
      'study-1',
      'transcriptionSummary',
    )

    expect(db.collection).toHaveBeenCalledWith('jobs')
    expect(filters).toEqual([
      ['studyId', '==', 'study-1'],
      ['type', '==', 'transcriptionSummary'],
    ])
    expect(jobs).toEqual([
      { id: 'job-1', status: 'queued', userDocId: null },
      { id: 'job-2', status: 'done', userDocId: 'user-a' },
    ])
  })
})
