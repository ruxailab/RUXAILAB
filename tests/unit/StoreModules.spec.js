// Mock controllers directly
jest.mock('@/controllers/StudyController', () => {
  const instance = {
    updateStudy: jest.fn(),
    deleteStudy: jest.fn(),
    acceptStudyCollaboration: jest.fn(),
  }
  const MockStudyController = jest.fn().mockImplementation(() => instance)
  MockStudyController.instance = instance
  return MockStudyController
})

jest.mock('@/features/auth/controllers/AuthController', () => {
  const signOut = jest.fn()
  const Controller = jest.fn().mockImplementation(() => ({
    signOut,
    autoSignIn: jest.fn(),
  }))
  Controller.signOut = signOut
  return Controller
})

jest.mock('@/features/auth/controllers/UserController', () => {
  return jest.fn().mockImplementation(() => ({
    getById: jest.fn(),
  }))
})

jest.mock('@/shared/services/studyLoggingClient', () => ({
  cleanupStudyLoggingForOwner: jest.fn(),
}))

jest.mock('@/shared/services/studyLoggingRuntime', () => ({
  requestStudyLoggingLogout: jest.fn(),
}))

import TestModule from '@/store/modules/Study'
import AuthModule from '@/features/auth/store/Auth'

import TestController from '@/controllers/StudyController'
import AuthController from '@/features/auth/controllers/AuthController'
import { cleanupStudyLoggingForOwner } from '@/shared/services/studyLoggingClient'
import { requestStudyLoggingLogout } from '@/shared/services/studyLoggingRuntime'

/**
 * This is a simplified test that verifies error handling basics in the store modules.
 * Focuses on code structure validation.
 */
describe('Store Modules Error Handling Structure', () => {
  describe('Test Module Actions', () => {
    it('removes only the deleted study after a successful deletion', async () => {
      const state = {
        tests: [{ id: 'deleted' }, { id: 'keep' }],
        publicTests: [{ id: 'deleted' }, { id: 'public-keep' }],
        Test: { id: 'keep' },
      }
      const commit = jest.fn((type, payload) => {
        if (type === 'REMOVE_STUDY') TestModule.mutations.REMOVE_STUDY(state, payload)
      })
      TestController.instance.deleteStudy.mockResolvedValueOnce()

      await TestModule.actions.deleteStudy({ commit }, { id: 'deleted' })

      expect(state.tests).toEqual([{ id: 'keep' }])
      expect(state.publicTests).toEqual([{ id: 'public-keep' }])
      expect(state.Test).toEqual({ id: 'keep' })
    })

    it('propagates deletion failures without removing the study', async () => {
      const error = new Error('permission-denied')
      TestController.instance.deleteStudy.mockRejectedValueOnce(error)
      const commit = jest.fn()

      await expect(TestModule.actions.deleteStudy({ commit }, { id: 'keep' })).rejects.toThrow(error)

      expect(commit).not.toHaveBeenCalledWith('REMOVE_STUDY', expect.anything())
      expect(commit).toHaveBeenCalledWith('setError', { errorCode: 'studyError', message: error })
      expect(commit).toHaveBeenLastCalledWith('setLoading', false)
    })

    it('has error handling in updateStudy action', () => {
      expect(typeof TestModule.actions.updateStudy).toBe('function')

      const actionStr = TestModule.actions.updateStudy.toString()
      expect(actionStr).toContain('try')
      expect(actionStr).toContain('catch')
      expect(actionStr).toContain('finally')

      expect(actionStr).toContain('catch (err)')
      expect(actionStr).toContain('setError')
      expect(actionStr).toContain('setLoading')
    })

    it('commits the rebased study returned by the controller', async () => {
      const payload = { id: 'study-1', testType: 'CARD_SORTING' }
      const rebasedStudy = {
        ...payload,
        testStructure: ['remote change', 'local change'],
      }
      const result = {
        status: 'updated',
        changedFields: ['testStructure'],
        rebasedStudy,
      }
      TestController.instance.updateStudy.mockResolvedValueOnce(result)
      const commit = jest.fn()

      await expect(
        TestModule.actions.updateStudy({ commit }, payload),
      ).resolves.toBe(result)

      expect(TestController.instance.updateStudy).toHaveBeenCalledWith(payload)
      expect(commit).toHaveBeenCalledWith('SET_TEST', rebasedStudy)
    })

    it('commits the payload when the controller has no patch baseline', async () => {
      const result = { status: 'updated', changedFields: ['testTitle'] }
      TestController.instance.updateStudy.mockResolvedValueOnce(result)
      const commit = jest.fn()
      const payload = { id: 'study-2', testTitle: 'Updated title' }

      await TestModule.actions.updateStudy({ commit }, payload)

      expect(commit).toHaveBeenCalledWith('SET_TEST', payload)
    })

    it('has error handling in acceptStudyCollaboration action', () => {
      expect(typeof TestModule.actions.acceptStudyCollaboration).toBe(
        'function',
      )

      const actionStr = TestModule.actions.acceptStudyCollaboration.toString()
      expect(actionStr).toContain('try')
      expect(actionStr).toContain('catch')
      expect(actionStr).toContain('finally')

      expect(actionStr).toContain('catch (err)')
      expect(actionStr).toContain('setError')
      expect(actionStr).toContain('setLoading')
      expect(actionStr).toContain('throw err')
    })
  })

  describe('Auth Module Actions', () => {
    it('has error handling in logout action', () => {
      expect(typeof AuthModule.actions.logout).toBe('function')

      const actionStr = AuthModule.actions.logout.toString()
      expect(actionStr).toContain('try')
      expect(actionStr).toContain('catch')
      expect(actionStr).toContain('finally')

      expect(actionStr).toContain('catch (err)')
      expect(actionStr).toContain('SET_TOAST')
      expect(actionStr).toContain('setLoading')
    })

    it('removes the departing account logging queues on logout', async () => {
      const commit = jest.fn()

      await AuthModule.actions.logout(
        { commit, state: { user: { id: 'participant-1' } } },
        { silent: true },
      )

      expect(cleanupStudyLoggingForOwner).toHaveBeenCalledWith('participant-1')
      expect(requestStudyLoggingLogout).toHaveBeenCalledWith('participant-1')
      expect(
        requestStudyLoggingLogout.mock.invocationCallOrder[0],
      ).toBeLessThan(AuthController.signOut.mock.invocationCallOrder[0])
    })

    it('unsubscribes from notifications before signOut on logout', async () => {
      const commit = jest.fn()
      const dispatch = jest.fn().mockResolvedValue()

      await AuthModule.actions.logout(
        { commit, state: { user: { id: 'participant-1' } }, dispatch },
        { silent: true },
      )

      expect(dispatch).toHaveBeenCalledWith('unsubscribeFromNotifications')
      expect(dispatch.mock.invocationCallOrder[0]).toBeLessThan(
        AuthController.signOut.mock.invocationCallOrder[0],
      )
    })

    it('has error handling in autoSignIn action', () => {
      expect(typeof AuthModule.actions.autoSignIn).toBe('function')

      const actionStr = AuthModule.actions.autoSignIn.toString()
      expect(actionStr).toContain('try')
      expect(actionStr).toContain('catch')

      expect(actionStr).toContain('catch (e)')
      expect(actionStr).toContain('SET_TOAST')
    })
  })
})
