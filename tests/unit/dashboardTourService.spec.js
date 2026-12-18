import {
  doc,
  getFirestore,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore'
import { claimDashboardTour } from '@/features/dashboard/services/dashboardTour'

jest.mock('firebase/firestore', () => ({
  doc: jest.fn(),
  getFirestore: jest.fn(),
  runTransaction: jest.fn(),
  serverTimestamp: jest.fn(),
}))

let transaction
let profile
beforeEach(() => {
  profile = {}
  getFirestore.mockReturnValue('database')
  doc.mockReturnValue('user-reference')
  serverTimestamp.mockReturnValue('server-time')
  transaction = {
    get: jest.fn(async () => ({ exists: () => true, data: () => profile })),
    update: jest.fn((ref, fields) => Object.assign(profile, fields)),
  }
  runTransaction.mockImplementation((db, callback) => callback(transaction))
})

it('records the first display on the account and suppresses a second device', async () => {
  expect(await claimDashboardTour('user', false, () => true)).toBe(true)
  expect(doc).toHaveBeenCalledWith('database', 'users', 'user')
  expect(transaction.update).toHaveBeenCalledWith('user-reference', {
    dashboardTourSeenAt: 'server-time',
  })
  expect(await claimDashboardTour('user', false, () => true)).toBe(false)
  expect(transaction.update).toHaveBeenCalledTimes(1)
})

it('migrates a browser record without showing the tour again', async () => {
  expect(await claimDashboardTour('user', true, () => true)).toBe(false)
  expect(profile.dashboardTourSeenAt).toBe('server-time')
})

it('does not claim a tour after navigation or account changes', async () => {
  expect(await claimDashboardTour('user', false, () => false)).toBe(false)
  expect(transaction.update).not.toHaveBeenCalled()
})

it('does not create a missing user profile', async () => {
  transaction.get.mockResolvedValue({ exists: () => false })
  expect(await claimDashboardTour('user', false, () => true)).toBe(false)
  expect(transaction.update).not.toHaveBeenCalled()
})

it('propagates transaction failures without granting a display', async () => {
  runTransaction.mockRejectedValue(new Error('offline'))
  await expect(claimDashboardTour('user', false, () => true)).rejects.toThrow(
    'offline',
  )
})
