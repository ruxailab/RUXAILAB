import fs from 'fs'
import path from 'path'
import en from '@/app/plugins/locales/en.json'
import es from '@/app/plugins/locales/es.json'

const mockDispatch = jest.fn()
const mockPush = jest.fn()
const mockShowError = jest.fn()
const mockShowSuccess = jest.fn()
const mockGetAuth = jest.fn()
const mockReauthWithCredential = jest.fn()
const mockReauthWithPopup = jest.fn()

jest.mock('vuex', () => ({ useStore: () => ({ dispatch: mockDispatch }) }))
jest.mock('vue-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('@/shared/utils/toast', () => ({
  showError: (...args) => mockShowError(...args),
  showSuccess: (...args) => mockShowSuccess(...args),
}))
jest.mock('firebase/auth', () => ({
  getAuth: (...args) => mockGetAuth(...args),
  reauthenticateWithCredential: (...args) => mockReauthWithCredential(...args),
  reauthenticateWithPopup: (...args) => mockReauthWithPopup(...args),
  EmailAuthProvider: { credential: () => ({}) },
  GoogleAuthProvider: function GoogleAuthProvider() {},
}))

import { useDeleteAccount } from '@/features/auth/composables/useDeleteAccount'

const emailUser = {
  uid: 'u1',
  email: 'user@example.com',
  providerData: [{ providerId: 'password' }],
}
const googleUser = {
  ...emailUser,
  providerData: [{ providerId: 'google.com' }],
}

const authError = (code) => Object.assign(new Error(code), { code })

const hasKey = (messages, key) =>
  key.split('.').reduce((node, part) => node?.[part], messages) !== undefined

const runEmailDelete = async () => {
  const composable = useDeleteAccount()
  composable.userPassword.value = 'Secret@123'
  await composable.handleDeleteAccount()
}

describe('useDeleteAccount', () => {
  beforeEach(() => {
    mockGetAuth.mockReturnValue({ currentUser: emailUser })
    mockReauthWithCredential.mockResolvedValue()
    mockReauthWithPopup.mockResolvedValue()
    mockDispatch.mockResolvedValue()
  })

  it('every toast key used by the account composables exists in en and es', () => {
    const files = ['useDeleteAccount.js', 'useChangePassword.js'].map((f) =>
      fs.readFileSync(
        path.join(__dirname, '../../src/features/auth/composables', f),
        'utf8',
      ),
    )
    const keys = new Set(
      files.flatMap((src) =>
        [...src.matchAll(/'((?:errors|profile)\.[A-Za-z0-9_.]+)'/g)].map(
          (m) => m[1],
        ),
      ),
    )

    expect(keys.size).toBeGreaterThan(0)
    const missing = [...keys].flatMap((key) => [
      ...(hasKey(en, key) ? [] : [`en: ${key}`]),
      ...(hasKey(es, key) ? [] : [`es: ${key}`]),
    ])
    expect(missing).toEqual([])
  })

  it('shows a single toast when the server-side deletion fails', async () => {
    mockDispatch.mockRejectedValue(authError('functions/internal'))

    await runEmailDelete()

    expect(mockShowError).toHaveBeenCalledTimes(1)
    expect(mockShowError).toHaveBeenCalledWith('profile.accountDeletionFailed')
  })

  it('shows the permission message for a callable permission-denied error', async () => {
    mockDispatch.mockRejectedValue(authError('functions/permission-denied'))

    await runEmailDelete()

    expect(mockShowError).toHaveBeenCalledTimes(1)
    expect(mockShowError).toHaveBeenCalledWith('profile.permissionDenied')
  })

  it('shows the network message when re-authentication cannot reach the server', async () => {
    mockReauthWithCredential.mockRejectedValue(
      authError('auth/network-request-failed'),
    )

    await runEmailDelete()

    expect(mockShowError).toHaveBeenCalledTimes(1)
    expect(mockShowError).toHaveBeenCalledWith('errors.networkError')
    expect(mockDispatch).not.toHaveBeenCalled()
  })

  it('uses the deletion-specific message when a recent login is required', async () => {
    mockReauthWithCredential.mockRejectedValue(
      authError('auth/requires-recent-login'),
    )

    await runEmailDelete()

    expect(mockShowError).toHaveBeenCalledWith(
      'profile.recentLoginRequiredForDeletion',
    )
  })

  it('shows a single toast when a Google user closes the popup', async () => {
    mockGetAuth.mockReturnValue({ currentUser: googleUser })
    mockReauthWithPopup.mockRejectedValue(
      authError('auth/popup-closed-by-user'),
    )

    await useDeleteAccount().handleDeleteConfirmText()

    expect(mockShowError).toHaveBeenCalledTimes(1)
    expect(mockShowError).toHaveBeenCalledWith('errors.authenticationCancelled')
  })

  it('deletes the account and signs out on success', async () => {
    await runEmailDelete()

    expect(mockDispatch).toHaveBeenCalledWith('deleteAuth', {
      user: emailUser,
      password: 'Secret@123',
    })
    expect(mockShowSuccess).toHaveBeenCalledWith(
      'profile.accountDeletedSuccess',
    )
    expect(mockShowError).not.toHaveBeenCalled()
    expect(mockPush).toHaveBeenCalledWith('/signin')
  })
})
