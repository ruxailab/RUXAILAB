import { getMetadata, listAll, ref as storageRef } from 'firebase/storage'
import { getStudyStorageSize } from '@/shared/services/studyStorageService'

jest.mock('@/app/plugins/firebase', () => ({ storage: {} }))
jest.mock('firebase/storage', () => ({
  getMetadata: jest.fn(),
  listAll: jest.fn(),
  ref: jest.fn(),
}))

describe('Study storage size', () => {
  beforeEach(() => {
    storageRef.mockImplementation((storage, fullPath) => ({ fullPath }))
    listAll.mockResolvedValue({ items: [], prefixes: [] })
  })

  it('includes files in nested folders within the selected study', async () => {
    listAll.mockImplementation(async ({ fullPath }) => {
      if (fullPath === 'tests/study-1') {
        return { items: [{ fullPath: `${fullPath}/root.png` }], prefixes: [{ fullPath: `${fullPath}/user` }] }
      }
      if (fullPath === 'tests/study-1/user') {
        return { items: [], prefixes: [{ fullPath: `${fullPath}/recordings` }] }
      }
      return { items: [{ fullPath: `${fullPath}/audio.webm` }], prefixes: [] }
    })
    getMetadata.mockImplementation(async ({ fullPath }) => ({
      size: fullPath.endsWith('root.png') ? 1024 : 2048,
    }))

    await expect(getStudyStorageSize('study-1')).resolves.toBe(3072)
    expect(listAll.mock.calls.map(([reference]) => reference.fullPath)).toEqual([
      'tests/study-1', 'tests/study-1/user', 'tests/study-1/user/recordings',
    ])
    expect(getMetadata).toHaveBeenCalledTimes(2)
  })

  it('returns zero for successfully read empty storage', async () => {
    await expect(getStudyStorageSize('study-1')).resolves.toBe(0)
  })

  it('propagates permission errors instead of returning a false zero', async () => {
    listAll.mockRejectedValueOnce(new Error('storage/unauthorized'))
    await expect(getStudyStorageSize('study-1')).rejects.toThrow('storage/unauthorized')
  })

  it('does not present an unknown file size as zero', async () => {
    listAll.mockResolvedValue({ items: [{}], prefixes: [] })
    getMetadata.mockResolvedValue({})
    await expect(getStudyStorageSize('study-1')).rejects.toThrow('Invalid storage file size')
  })
})
