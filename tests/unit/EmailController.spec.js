import EmailController from '@/shared/controllers/EmailController'
import { FirebaseFunctionsController } from '@/app/plugins/firebase/FirebaseFunctionsService'

jest.mock('@/app/plugins/firebase/FirebaseFunctionsService', () => ({
  FirebaseFunctionsController: {
    callHttpsCallableFunction: jest.fn(),
  },
}))

describe('EmailController', () => {
  let emailController
  let consoleErrorSpy

  beforeEach(() => {
    jest.clearAllMocks()
    emailController = new EmailController()
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    consoleErrorSpy.mockRestore()
  })

  describe('Structure', () => {
    it('should have send method', () => {
      expect(typeof emailController.send).toBe('function')
    })
  })

  describe('send', () => {
    it('should call FirebaseFunctionsController with sendEmail and payload', async () => {
      FirebaseFunctionsController.callHttpsCallableFunction.mockResolvedValue({
        data: {},
      })

      const payload = {
        to: 'test@example.com',
        subject: 'Test Subject',
        template: 'invitation',
        data: { name: 'Test User' },
      }

      await emailController.send(payload)

      expect(
        FirebaseFunctionsController.callHttpsCallableFunction,
      ).toHaveBeenCalledWith('sendEmail', payload)
    })

    it('should return success response when email is sent successfully', async () => {
      FirebaseFunctionsController.callHttpsCallableFunction.mockResolvedValue({
        data: {},
      })

      const payload = {
        to: 'test@example.com',
        subject: 'Test Subject',
        template: 'invitation',
      }

      const result = await emailController.send(payload)

      expect(result).toEqual({
        success: true,
        message: 'Email sent successfully.',
      })
    })

    it('should return error response when request fails', async () => {
      const mockError = new Error('Network error')
      FirebaseFunctionsController.callHttpsCallableFunction.mockRejectedValue(
        mockError,
      )

      const payload = {
        to: 'test@example.com',
        subject: 'Test Subject',
        template: 'invitation',
      }

      const result = await emailController.send(payload)

      expect(result).toEqual({
        success: false,
        message: 'Network error',
      })
    })

    it('should handle server error responses', async () => {
      const mockError = new Error('Internal Server Error')
      FirebaseFunctionsController.callHttpsCallableFunction.mockRejectedValue(
        mockError,
      )

      const result = await emailController.send({
        to: 'invalid@test.com',
        subject: 'Test',
      })

      expect(result.success).toBe(false)
      expect(result.message).toBe('Internal Server Error')
    })
  })
})
