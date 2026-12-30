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

jest.unstable_mockModule('../src/core/firebase/f.firebase.js', () => ({
  admin: {
    auth: jest.fn().mockReturnValue({
      generatePasswordResetLink,
      generateEmailVerificationLink,
      getUserByEmail,
    }),
    firestore: jest.fn(() => ({
      collection: jest.fn((collectionName) => {
        if (collectionName === 'tests') {
          return {
            doc: jest.fn(() => ({
              get: mockStudyGet,
            })),
          }
        }
        if (collectionName === 'users') {
          return {
            doc: jest.fn(() => ({
              get: mockUserGet,
            })),
          }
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
  readFileSync: jest.fn().mockReturnValue(
    [
      'title:{{title}}',
      'description:{{description}}',
      'message:{{message}}',
      'testTitle:{{testTitle}}',
      'adminName:{{adminName}}',
      'adminEmail:{{adminEmail}}',
      'invitationLink:{{invitationLink}}',
      'userName:{{userName}}',
      'verificationLink:{{verificationLink}}',
      'resetLink:{{resetLink}}',
      'sessionLink:{{sessionLink}}',
      'sessionMessage:{{sessionMessage}}',
      'actionLink:{{actionLink}}',
      'actionText:{{actionText}}',
      'author:{{author}}',
    ].join('|'),
  ),
}))

const { sendEmail } = await import('../src/features/email/interface/sendEmail.js')
const { resetEmailRateLimit } = await import(
  '../src/features/email/service/emailRateLimit.js'
)
const nodemailerMock = await import('nodemailer')

const SITE_URL = 'http://test.com'
const STUDY_ID = 'study-1'
const ADMIN_UID = 'admin-1'
const MANAGER_UID = 'manager-1'
const STRANGER_UID = 'stranger-1'
const MEMBER_EMAIL = 'member@test.com'
const HTML_PAYLOAD = '<img src=x onerror=alert(1)>'
const ESCAPED_HTML_PAYLOAD = '&lt;img src=x onerror=alert(1)&gt;'

const passwordAuth = (uid, email) => ({
  uid,
  token: {
    email,
    firebase: { sign_in_provider: 'password' },
  },
})

const anonymousAuth = () => ({
  uid: 'anon-1',
  token: {
    email: 'anon@test.com',
    firebase: { sign_in_provider: 'anonymous' },
  },
})

const studySnapshot = (overrides = {}) => ({
  exists: true,
  id: STUDY_ID,
  data: () => ({
    testTitle: 'Secure Study',
    testDescription: 'Study description',
    testAdmin: {
      userDocId: ADMIN_UID,
      email: 'admin@test.com',
      name: 'Admin User',
    },
    studyRoleMap: {
      [ADMIN_UID]: 0,
      [MANAGER_UID]: 4,
    },
    cooperators: [],
    ...overrides,
  }),
})

const userSnapshot = (accessLevel = 1) => ({
  exists: true,
  data: () => ({ accessLevel }),
})

const getTransport = () =>
  nodemailerMock.default.createTransport.mock.results[0]?.value

const getLastMail = () => getTransport()?.sendMail.mock.calls[0]?.[0]

describe('sendEmail security regressions (GHSA-4p3r-7932-3vc5)', () => {
  const originalEnv = process.env

  beforeEach(() => {
    jest.clearAllMocks()
    resetEmailRateLimit()
    process.env = {
      ...originalEnv,
      SMTP_HOST: 'smtp.test.com',
      SMTP_USER: 'no-reply@ruxailab.test',
      SITE_URL,
    }

    generatePasswordResetLink.mockResolvedValue('https://reset.link')
    generateEmailVerificationLink.mockResolvedValue('https://verify.link')
    getUserByEmail.mockResolvedValue({
      uid: 'user-1',
      email: MEMBER_EMAIL,
      displayName: 'Member User',
    })
    mockStudyGet.mockResolvedValue(studySnapshot())
    mockUserGet.mockResolvedValue(userSnapshot())
    nodemailerMock.default.createTransport.mockReturnValue({
      sendMail: jest.fn().mockResolvedValue({ messageId: '123' }),
    })
  })

  afterAll(() => {
    process.env = originalEnv
  })

  describe('arbitrary file read / SSRF', () => {
    it('creates the transporter with file and URL access disabled', async () => {
      await sendEmail({
        data: {
          template: 'passwordReset',
          to: MEMBER_EMAIL,
        },
      })

      expect(nodemailerMock.default.createTransport).toHaveBeenCalledWith(
        expect.objectContaining({
          disableFileAccess: true,
          disableUrlAccess: true,
        }),
      )
    })

    it('rejects caller-controlled attachments instead of forwarding them to Nodemailer', async () => {
      await expect(
        sendEmail({
          data: {
            template: 'passwordReset',
            to: MEMBER_EMAIL,
            attachments: [
              {
                filename: 'notes.txt',
                path: 'package.json',
              },
            ],
          },
        }),
      ).rejects.toMatchObject({
        code: 'invalid-argument',
      })

      expect(nodemailerMock.default.createTransport).not.toHaveBeenCalled()
    })

    it('does not pass attachment path or href values to sendMail', async () => {
      await expect(
        sendEmail({
          auth: passwordAuth(ADMIN_UID, 'admin@test.com'),
          data: {
            template: 'invite',
            to: MEMBER_EMAIL,
            studyId: STUDY_ID,
            attachments: [
              {
                filename: 'remote.txt',
                href: 'http://127.0.0.1/internal',
              },
            ],
            data: {
              studyId: STUDY_ID,
              invitationLink: `${SITE_URL}/testview/${STUDY_ID}/invite-token`,
              message: 'Hello',
            },
          },
        }),
      ).rejects.toMatchObject({
        code: 'invalid-argument',
      })

      expect(nodemailerMock.default.createTransport).not.toHaveBeenCalled()
    })
  })

  describe('authentication and authorization', () => {
    it('rejects unauthenticated emailVerification requests', async () => {
      await expect(
        sendEmail({
          data: {
            template: 'emailVerification',
            to: MEMBER_EMAIL,
            data: { userName: 'Jane Doe' },
          },
        }),
      ).rejects.toMatchObject({
        code: 'unauthenticated',
      })

      expect(generateEmailVerificationLink).not.toHaveBeenCalled()
      expect(nodemailerMock.default.createTransport).not.toHaveBeenCalled()
    })

    it('rejects anonymous emailVerification requests', async () => {
      await expect(
        sendEmail({
          auth: anonymousAuth(),
          data: {
            template: 'emailVerification',
            to: 'anon@test.com',
            data: { userName: 'Anon' },
          },
        }),
      ).rejects.toMatchObject({
        code: 'permission-denied',
      })

      expect(nodemailerMock.default.createTransport).not.toHaveBeenCalled()
    })

    it('rejects emailVerification when the recipient is not the authenticated account', async () => {
      await expect(
        sendEmail({
          auth: passwordAuth('user-1', 'owner@test.com'),
          data: {
            template: 'emailVerification',
            to: 'someone-else@test.com',
            data: { userName: 'Owner' },
          },
        }),
      ).rejects.toMatchObject({
        code: 'permission-denied',
      })

      expect(generateEmailVerificationLink).not.toHaveBeenCalled()
    })

    it.each(['invite', 'session-invite', 'message'])(
      'rejects %s when the authenticated caller has no study manager role',
      async (template) => {
        await expect(
          sendEmail({
            auth: passwordAuth(STRANGER_UID, 'stranger@test.com'),
            data: {
              template,
              to: MEMBER_EMAIL,
              studyId: STUDY_ID,
              data: {
                studyId: STUDY_ID,
                invitationLink: `${SITE_URL}/testview/${STUDY_ID}/invite-token`,
                sessionLink: `${SITE_URL}/testview/${STUDY_ID}/session-1`,
                message: 'Hello',
                title: 'Hello',
              },
            },
          }),
        ).rejects.toMatchObject({
          code: 'permission-denied',
        })

        expect(nodemailerMock.default.createTransport).not.toHaveBeenCalled()
      },
    )

    it.each(['invite', 'session-invite', 'message'])(
      'rejects %s when studyId is missing',
      async (template) => {
        await expect(
          sendEmail({
            auth: passwordAuth(ADMIN_UID, 'admin@test.com'),
            data: {
              template,
              to: MEMBER_EMAIL,
              data: {
                invitationLink: `${SITE_URL}/testview/${STUDY_ID}/invite-token`,
                sessionLink: `${SITE_URL}/testview/${STUDY_ID}/session-1`,
                message: 'Hello',
                title: 'Hello',
              },
            },
          }),
        ).rejects.toMatchObject({
          code: 'invalid-argument',
        })

        expect(nodemailerMock.default.createTransport).not.toHaveBeenCalled()
      },
    )

    it('allows a study admin to send an invite after authorization', async () => {
      const result = await sendEmail({
        auth: passwordAuth(ADMIN_UID, 'admin@test.com'),
        data: {
          template: 'invite',
          to: MEMBER_EMAIL,
          studyId: STUDY_ID,
          data: {
            studyId: STUDY_ID,
            invitationLink: `${SITE_URL}/testview/${STUDY_ID}/invite-token`,
            message: 'Welcome',
          },
        },
      })

      expect(result).toBe('Email sent successfully.')
      expect(mockStudyGet).toHaveBeenCalled()
      expect(getLastMail()).toEqual(
        expect.objectContaining({
          to: MEMBER_EMAIL,
        }),
      )
    })
  })

  describe('HTML and link injection', () => {
    it('escapes HTML in emailVerification userName', async () => {
      await sendEmail({
        auth: passwordAuth('user-1', MEMBER_EMAIL),
        data: {
          template: 'emailVerification',
          to: MEMBER_EMAIL,
          data: { userName: HTML_PAYLOAD },
        },
      })

      const html = getLastMail()?.html || ''
      expect(html).not.toContain(HTML_PAYLOAD)
      expect(html).toContain(ESCAPED_HTML_PAYLOAD)
    })

    it('escapes HTML in invite message and title fields', async () => {
      await sendEmail({
        auth: passwordAuth(ADMIN_UID, 'admin@test.com'),
        data: {
          template: 'invite',
          to: MEMBER_EMAIL,
          studyId: STUDY_ID,
          data: {
            studyId: STUDY_ID,
            title: HTML_PAYLOAD,
            message: HTML_PAYLOAD,
            invitationLink: `${SITE_URL}/testview/${STUDY_ID}/invite-token`,
          },
        },
      })

      const html = getLastMail()?.html || ''
      expect(html).not.toContain(HTML_PAYLOAD)
      expect(html).toContain(ESCAPED_HTML_PAYLOAD)
    })

    it('rejects invitation links outside SITE_URL', async () => {
      await expect(
        sendEmail({
          auth: passwordAuth(ADMIN_UID, 'admin@test.com'),
          data: {
            template: 'invite',
            to: MEMBER_EMAIL,
            studyId: STUDY_ID,
            data: {
              studyId: STUDY_ID,
              invitationLink: 'https://evil.example/phish',
              message: 'Hello',
            },
          },
        }),
      ).rejects.toMatchObject({
        code: 'invalid-argument',
      })

      expect(nodemailerMock.default.createTransport).not.toHaveBeenCalled()
    })

    it('rejects session links outside SITE_URL', async () => {
      await expect(
        sendEmail({
          auth: passwordAuth(ADMIN_UID, 'admin@test.com'),
          data: {
            template: 'session-invite',
            to: MEMBER_EMAIL,
            studyId: STUDY_ID,
            data: {
              studyId: STUDY_ID,
              sessionLink: 'https://evil.example/session',
              sessionMessage: 'Join',
            },
          },
        }),
      ).rejects.toMatchObject({
        code: 'invalid-argument',
      })

      expect(nodemailerMock.default.createTransport).not.toHaveBeenCalled()
    })

    it('rejects message action links outside SITE_URL', async () => {
      await expect(
        sendEmail({
          auth: passwordAuth(ADMIN_UID, 'admin@test.com'),
          data: {
            template: 'message',
            to: MEMBER_EMAIL,
            studyId: STUDY_ID,
            data: {
              studyId: STUDY_ID,
              title: 'Hello',
              message: 'Body',
              actionLink: 'https://evil.example/login',
            },
          },
        }),
      ).rejects.toMatchObject({
        code: 'invalid-argument',
      })

      expect(nodemailerMock.default.createTransport).not.toHaveBeenCalled()
    })

    it('does not use a caller-controlled subject', async () => {
      await sendEmail({
        data: {
          template: 'passwordReset',
          to: MEMBER_EMAIL,
          subject: 'Attacker controlled subject',
        },
      })

      expect(getLastMail()?.subject).not.toBe('Attacker controlled subject')
    })
  })

  describe('account enumeration and error leakage', () => {
    it('does not reveal whether a passwordReset email is registered', async () => {
      const authError = new Error(
        'There is no user record corresponding to this identifier. The user may have been deleted.',
      )
      authError.code = 'auth/user-not-found'
      generatePasswordResetLink.mockRejectedValueOnce(authError)

      await expect(
        sendEmail({
          data: {
            template: 'passwordReset',
            to: 'missing@test.com',
          },
        }),
      ).resolves.toBe('Email sent successfully.')

      expect(nodemailerMock.default.createTransport).not.toHaveBeenCalled()
    })

    it('does not return raw Admin SDK messages for emailVerification lookup failures', async () => {
      const authError = new Error(
        'There is no user record corresponding to this identifier. The user may have been deleted.',
      )
      authError.code = 'auth/user-not-found'
      generateEmailVerificationLink.mockRejectedValueOnce(authError)

      await expect(
        sendEmail({
          auth: passwordAuth('user-1', MEMBER_EMAIL),
          data: {
            template: 'emailVerification',
            to: MEMBER_EMAIL,
          },
        }),
      ).rejects.toMatchObject({
        code: 'internal',
        message: 'Error sending email',
      })
    })

    it('does not return raw SMTP error messages to the caller', async () => {
      nodemailerMock.default.createTransport.mockReturnValueOnce({
        sendMail: jest.fn().mockRejectedValueOnce(new Error('SMTP Error')),
      })

      await expect(
        sendEmail({
          data: {
            template: 'passwordReset',
            to: MEMBER_EMAIL,
          },
        }),
      ).rejects.toMatchObject({
        code: 'internal',
        message: 'Error sending email',
      })
    })
  })

  describe('abuse controls', () => {
    it('rate-limits repeated passwordReset requests for the same recipient', async () => {
      const results = []

      for (let attempt = 0; attempt < 12; attempt += 1) {
        try {
          results.push(
            await sendEmail({
              data: {
                template: 'passwordReset',
                to: MEMBER_EMAIL,
              },
            }),
          )
        } catch (error) {
          results.push(error)
        }
      }

      expect(results.some((result) => result?.code === 'resource-exhausted')).toBe(
        true,
      )
    })
  })
})
