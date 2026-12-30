import { jest } from '@jest/globals'

const generatePasswordResetLink = jest.fn()
const generateEmailVerificationLink = jest.fn()
const getUserByEmail = jest.fn()
const mockStudyGet = jest.fn()
const mockUserGet = jest.fn()

const composeOnCall = (opts) => {
  const handler = opts?.handler || opts
  const middlewares = opts?.middlewares || []
  return middlewares.reduceRight(
    (next, middleware) => (request) => middleware(request, () => next(request)),
    handler,
  )
}

jest.unstable_mockModule('../../../core/firebase/f.firebase.js', () => ({
  admin: {
    auth: jest.fn().mockReturnValue({
      generatePasswordResetLink,
      generateEmailVerificationLink,
      getUserByEmail,
    }),
    firestore: jest.fn(() => ({
      collection: jest.fn((collectionName) => {
        if (collectionName === 'tests') {
          return { doc: jest.fn(() => ({ get: mockStudyGet })) }
        }
        if (collectionName === 'users') {
          return { doc: jest.fn(() => ({ get: mockUserGet })) }
        }
        throw new Error(`Unexpected collection: ${collectionName}`)
      }),
    })),
  },
  getRegion: jest.fn(() => 'europe-west6'),
  functions: {
    onCall: jest.fn(composeOnCall),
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

const { sendEmail } = await import('../interface/sendEmail.js')
const { resetEmailRateLimit } = await import('../service/emailRateLimit.js')
const nodemailerMock = await import('nodemailer')

const adminAuth = {
  uid: 'admin-1',
  token: {
    email: 'admin@test.com',
    firebase: { sign_in_provider: 'password' },
  },
}

describe('sendEmail', () => {
  const originalEnv = process.env

  beforeEach(() => {
    jest.clearAllMocks()
    resetEmailRateLimit()
    process.env = {
      ...originalEnv,
      SMTP_HOST: 'smtp.test.com',
      SITE_URL: 'http://test.com',
    }
    generatePasswordResetLink.mockResolvedValue('https://reset.link')
    generateEmailVerificationLink.mockResolvedValue('https://verify.link')
    getUserByEmail.mockResolvedValue({
      email: 'user@test.com',
      displayName: 'Jane Doe',
    })
    mockStudyGet.mockResolvedValue({
      exists: true,
      id: 'study-1',
      data: () => ({
        testTitle: 'Test 1',
        testDescription: 'Desc',
        testAdmin: {
          userDocId: 'admin-1',
          email: 'admin@test.com',
          name: 'Admin',
        },
        studyRoleMap: { 'admin-1': 0 },
      }),
    })
    mockUserGet.mockResolvedValue({
      exists: true,
      data: () => ({ accessLevel: 1 }),
    })
    nodemailerMock.default.createTransport.mockReturnValue({
      sendMail: jest.fn().mockResolvedValue({ messageId: '123' }),
    })
  })

  afterAll(() => {
    process.env = originalEnv
  })

  it('should send an invite email correctly', async () => {
    const res = await sendEmail({
      auth: adminAuth,
      data: {
        template: 'invite',
        to: 'user@test.com',
        studyId: 'study-1',
        data: {
          message: 'Hello',
          invitationLink: 'http://test.com/testview/study-1/invite-token',
        },
      },
    })

    expect(res).toBe('Email sent successfully.')
    expect(nodemailerMock.default.createTransport).toHaveBeenCalled()
  })

  it('uses the study invitation link in invite emails', async () => {
    await sendEmail({
      auth: adminAuth,
      data: {
        template: 'invite',
        to: 'user@test.com',
        studyId: 'study-1',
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
    const res = await sendEmail({
      auth: {
        uid: 'user-1',
        token: {
          email: 'user@test.com',
          firebase: { sign_in_provider: 'password' },
        },
      },
      data: {
        template: 'emailVerification',
        to: 'user@test.com',
        data: {
          userName: 'Jane Doe',
        },
      },
    })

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

  it('defaults the username when none is provided for email verification', async () => {
    await sendEmail({
      auth: {
        uid: 'user-1',
        token: {
          email: 'user@test.com',
          firebase: { sign_in_provider: 'password' },
        },
      },
      data: {
        template: 'emailVerification',
        to: 'user@test.com',
        data: {},
      },
    })

    const transport =
      nodemailerMock.default.createTransport.mock.results[0].value
    expect(transport.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining('userName: user@test.com'),
      }),
    )
  })

  it('should send a password reset email correctly', async () => {
    const res = await sendEmail({
      data: {
        template: 'passwordReset',
        to: 'user@test.com',
      },
    })

    expect(res).toBe('Email sent successfully.')
    expect(nodemailerMock.default.createTransport).toHaveBeenCalled()

    const transport =
      nodemailerMock.default.createTransport.mock.results[0].value
    expect(transport.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining('Jane Doe'),
      }),
    )
  })

  it('should throw a generic HttpsError if sendMail fails', async () => {
    nodemailerMock.default.createTransport.mockReturnValueOnce({
      sendMail: jest.fn().mockRejectedValueOnce(new Error('SMTP Error')),
    })

    await expect(
      sendEmail({
        auth: adminAuth,
        data: {
          template: 'invite',
          to: 'user@test.com',
          studyId: 'study-1',
          data: { message: 'Hello' },
        },
      }),
    ).rejects.toMatchObject({
      code: 'internal',
      message: 'Error sending email',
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
            studyId: 'study-1',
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
          studyId: 'study-1',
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
          auth: adminAuth,
          data: {
            template,
            to: 'user@test.com',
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
