import { jest } from '@jest/globals'

jest.unstable_mockModule('../src/core/firebase/f.firebase.js', () => ({
  admin: {
    auth: jest.fn().mockReturnValue({
      generatePasswordResetLink: jest
        .fn()
        .mockResolvedValue('https://reset.link'),
      generateEmailVerificationLink: jest
        .fn()
        .mockResolvedValue('https://verify.link'),
    }),
  },
  functions: {
    onCall: jest.fn((opts) => opts?.handler || opts),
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

jest.unstable_mockModule('nodemailer', () => ({
  default: {
    createTransport: jest.fn().mockReturnValue({
      sendMail: jest.fn().mockResolvedValue({ messageId: '123' }),
    }),
  },
}))

jest.unstable_mockModule('fs', () => ({
  readFileSync: jest
    .fn()
    .mockReturnValue(
      'Template content resetLink: {{resetLink}}, invitationLink: {{invitationLink}}, message: {{message}}, testTitle: {{testTitle}} adminName: {{adminName}}, verificationLink: {{verificationLink}}, userName: {{userName}}.',
    ),
}))

const { sendEmail } = await import('../src/https/email.js')
const nodemailerMock = await import('nodemailer')

describe('email.js -> sendEmail', () => {
  const originalEnv = process.env

  beforeEach(() => {
    jest.clearAllMocks()
    process.env = {
      ...originalEnv,
      SMTP_HOST: 'smtp.test.com',
      SITE_URL: 'http://test.com',
    }
  })

  afterAll(() => {
    process.env = originalEnv
  })

  it('should send an invite email correctly', async () => {
    const data = {
      auth: { uid: 'admin-1' },
      data: {
        template: 'invite',
        to: 'user@test.com',
        subject: 'You are invited',
        data: {
          message: 'Hello',
          testTitle: 'Test 1',
          testDescription: 'Desc',
          adminEmail: 'admin@test.com',
          adminName: 'Admin',
          invitationLink: 'http://test.com/testview/study-1/invite-token',
        },
      },
    }

    const res = await sendEmail(data)
    expect(res).toBe('Email sent successfully.')
    expect(nodemailerMock.default.createTransport).toHaveBeenCalled()
  })

  it('uses the study invitation link in invite emails', async () => {
    await sendEmail({
      auth: { uid: 'admin-1' },
      data: {
        template: 'invite',
        to: 'user@test.com',
        subject: 'You are invited',
        data: {
          message: 'Hello',
          invitationLink: 'http://test.com/testview/study-1/invite-token',
        },
      },
    })

    const transport =
      nodemailerMock.default.createTransport.mock.results[0].value
    expect(transport.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining(
          'http://test.com/testview/study-1/invite-token',
        ),
      }),
    )
  })

  it('should send an email verification email with the link and username', async () => {
    const data = {
      data: {
        template: 'emailVerification',
        to: 'user@test.com',
        subject: 'Verify your email',
        data: {
          userName: 'Jane Doe',
        },
      },
    }

    const res = await sendEmail(data)
    expect(res).toBe('Email sent successfully.')

    const transport =
      nodemailerMock.default.createTransport.mock.results[0].value
    expect(transport.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining('https://verify.link'),
      }),
    )
    expect(transport.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining('Jane Doe'),
      }),
    )
  })

  it('defaults the username to "User" when none is provided for email verification', async () => {
    await sendEmail({
      data: {
        template: 'emailVerification',
        to: 'user@test.com',
        subject: 'Verify your email',
        data: {},
      },
    })

    const transport =
      nodemailerMock.default.createTransport.mock.results[0].value
    expect(transport.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining('userName: User'),
      }),
    )
  })

  it('should send a password reset email correctly', async () => {
    const data = {
      data: {
        template: 'passwordReset',
        to: 'user@test.com',
        subject: 'Reset Password',
      },
    }

    const res = await sendEmail(data)
    expect(res).toBe('Email sent successfully.')
    expect(nodemailerMock.default.createTransport).toHaveBeenCalled()
  })

  it('should throw HttpsError with code internal if sendMail fails', async () => {
    nodemailerMock.default.createTransport.mockReturnValueOnce({
      sendMail: jest.fn().mockRejectedValueOnce(new Error('SMTP Error')),
    })

    const data = {
      auth: { uid: 'admin-1' },
      data: {
        template: 'invite',
        to: 'user@test.com',
        subject: 'You are invited',
        data: { message: 'Hello' },
      },
    }

    await expect(sendEmail(data)).rejects.toMatchObject({
      code: 'internal',
      message: 'SMTP Error',
    })
  })

  it('should re-throw an existing HttpsError unchanged', async () => {
    const { functions: mockFunctions } = await import(
      '../src/core/firebase/f.firebase.js'
    )
    const httpsError = new mockFunctions.https.HttpsError(
      'permission-denied',
      'Permission denied',
    )
    nodemailerMock.default.createTransport.mockReturnValueOnce({
      sendMail: jest.fn().mockRejectedValueOnce(httpsError),
    })

    const data = {
      auth: { uid: 'admin-1' },
      data: {
        template: 'invite',
        to: 'user@test.com',
        subject: 'You are invited',
        data: { message: 'Hello' },
      },
    }

    await expect(sendEmail(data)).rejects.toMatchObject({
      code: 'permission-denied',
      message: 'Permission denied',
    })
  })

  it.each(['invite', 'session-invite', 'message'])(
    'rejects unauthenticated %s emails',
    async (template) => {
      await expect(
        sendEmail({
          data: {
            template,
            to: 'user@test.com',
            subject: 'Test',
            data: {},
          },
        }),
      ).rejects.toMatchObject({
        code: 'unauthenticated',
      })
      expect(nodemailerMock.default.createTransport).not.toHaveBeenCalled()
    },
  )

  it('rejects anonymous users for authenticated templates', async () => {
    await expect(
      sendEmail({
        auth: {
          uid: 'anon-1',
          token: { firebase: { sign_in_provider: 'anonymous' } },
        },
        data: {
          template: 'invite',
          to: 'user@test.com',
          subject: 'You are invited',
          data: {},
        },
      }),
    ).rejects.toMatchObject({
      code: 'permission-denied',
    })
    expect(nodemailerMock.default.createTransport).not.toHaveBeenCalled()
  })

  it.each([undefined, '', 'unknown'])(
    'rejects unsupported template %s',
    async (template) => {
      await expect(
        sendEmail({
          auth: { uid: 'admin-1' },
          data: {
            template,
            to: 'user@test.com',
            subject: 'Test',
            data: {},
          },
        }),
      ).rejects.toMatchObject({
        code: 'invalid-argument',
      })
      expect(nodemailerMock.default.createTransport).not.toHaveBeenCalled()
    },
  )
})
