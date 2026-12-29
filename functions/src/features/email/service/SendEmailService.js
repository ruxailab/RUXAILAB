import { fail } from '../../../core/errors.js'
import { ROLE, assertStudyAccess } from '../../../shared/auth/index.js'
import {
  AUTHENTICATED_EMAIL_TEMPLATES,
  EMAIL_SUBJECT,
  EMAIL_TEMPLATE,
  STUDY_EMAIL_TEMPLATES,
} from '../models/EmailTemplate.js'
import {
  assertAuthenticatedCaller,
  assertNoAttachments,
  assertRecipientMatchesCaller,
  assertSafeAppUrl,
  assertValidEmail,
  escapeHtml,
} from './emailContent.js'
import { assertEmailRateLimit } from './emailRateLimit.js'
import { renderEmailTemplate } from './renderEmailTemplate.js'

const SUCCESS_MESSAGE = 'Email sent successfully.'
const GENERIC_SEND_ERROR = 'Error sending email'

/**
 * Sends transactional RUXAILAB emails from a locked-down server-side contract.
 */
export class SendEmailService {
  /**
   * @param {object} deps
   * @param {import('../repositories/EmailAuthRepository.js').EmailAuthRepository} deps.authRepository
   * @param {import('../repositories/SmtpMailRepository.js').SmtpMailRepository} deps.mailRepository
   * @param {import('../../../shared/repositories/FirestoreStudyRepository.js').FirestoreStudyRepository} deps.studyRepository
   * @param {import('../../../shared/repositories/FirestoreUserRepository.js').FirestoreUserRepository} deps.userRepository
   * @param {NodeJS.ProcessEnv} [deps.env]
   */
  constructor({
    authRepository,
    mailRepository,
    studyRepository,
    userRepository,
    env = process.env,
  }) {
    this.authRepository = authRepository
    this.mailRepository = mailRepository
    this.studyRepository = studyRepository
    this.userRepository = userRepository
    this.env = env
  }

  /**
   * @param {object} params
   * @param {object} [params.auth]
   * @param {object} params.input
   * @returns {Promise<string>}
   */
  async execute({ auth, input }) {
    const template = input.template
    const recipient = assertValidEmail(input.to)
    const data = input.data && typeof input.data === 'object' ? input.data : {}

    assertNoAttachments(input.attachments)

    if (template === EMAIL_TEMPLATE.PASSWORD_RESET) {
      assertEmailRateLimit(`passwordReset:${recipient}`)
      return this.sendPasswordReset(recipient)
    }

    if (AUTHENTICATED_EMAIL_TEMPLATES.includes(template)) {
      assertAuthenticatedCaller(auth)
    }

    if (template === EMAIL_TEMPLATE.EMAIL_VERIFICATION) {
      assertRecipientMatchesCaller(auth, recipient)
      assertEmailRateLimit(`emailVerification:${auth.uid}`)
      return this.sendEmailVerification(recipient, auth, data)
    }

    if (STUDY_EMAIL_TEMPLATES.includes(template)) {
      const studyId = input.studyId || data.studyId
      if (!studyId) {
        fail('invalid-argument', 'studyId is required')
      }

      assertEmailRateLimit(`studyEmail:${auth.uid}`)
      const study = await this.loadAuthorizedStudy(studyId, auth.uid)
      return this.sendStudyEmail({
        template,
        recipient,
        study,
        auth,
        data,
      })
    }

    fail('invalid-argument', 'Unsupported email template')
  }

  /**
   * @param {string} recipient
   * @returns {Promise<string>}
   */
  async sendPasswordReset(recipient) {
    const siteUrl = this.requireSiteUrl()
    let resetLink

    try {
      resetLink = await this.authRepository.generatePasswordResetLink(
        recipient,
        {
          url: `${siteUrl}/signin`,
          handleCodeInApp: false,
        },
      )
    } catch (error) {
      if (error?.code === 'auth/user-not-found') {
        return SUCCESS_MESSAGE
      }
      fail('internal', GENERIC_SEND_ERROR)
    }

    const html = renderEmailTemplate(EMAIL_TEMPLATE.PASSWORD_RESET, {
      resetLink: escapeHtml(resetLink),
      userName: escapeHtml(await this.resolveRecipientName(recipient)),
    })

    await this.deliver({
      to: recipient,
      subject: EMAIL_SUBJECT[EMAIL_TEMPLATE.PASSWORD_RESET],
      html,
    })

    return SUCCESS_MESSAGE
  }

  /**
   * @param {string} recipient
   * @param {object} auth
   * @param {object} data
   * @returns {Promise<string>}
   */
  async sendEmailVerification(recipient, auth, data) {
    const siteUrl = this.requireSiteUrl()
    let verificationLink

    try {
      verificationLink =
        await this.authRepository.generateEmailVerificationLink(recipient, {
          url: `${siteUrl}/verify-email`,
          handleCodeInApp: false,
        })
    } catch {
      fail('internal', GENERIC_SEND_ERROR)
    }

    const userName =
      data.userName || auth?.token?.name || auth?.token?.email || 'User'

    const html = renderEmailTemplate(EMAIL_TEMPLATE.EMAIL_VERIFICATION, {
      verificationLink: escapeHtml(verificationLink),
      userName: escapeHtml(userName),
    })

    await this.deliver({
      to: recipient,
      subject: EMAIL_SUBJECT[EMAIL_TEMPLATE.EMAIL_VERIFICATION],
      html,
    })

    return SUCCESS_MESSAGE
  }

  /**
   * @param {object} params
   * @returns {Promise<string>}
   */
  async sendStudyEmail({ template, recipient, study, auth, data }) {
    const siteUrl = this.requireSiteUrl()
    const values = this.buildStudyTemplateValues({
      template,
      study,
      auth,
      data,
      siteUrl,
    })
    const html = renderEmailTemplate(template, values)

    await this.deliver({
      to: recipient,
      subject: EMAIL_SUBJECT[template],
      html,
    })

    return SUCCESS_MESSAGE
  }

  /**
   * @param {object} params
   * @returns {Record<string, string>}
   */
  buildStudyTemplateValues({ template, study, auth, data, siteUrl }) {
    const adminEmail = study?.testAdmin?.email || ''
    const adminName =
      study?.testAdmin?.name ||
      study?.testAdmin?.email ||
      auth?.token?.email ||
      ''

    if (template === EMAIL_TEMPLATE.INVITE) {
      return {
        invitationLink: escapeHtml(
          assertSafeAppUrl(data.invitationLink || siteUrl, siteUrl),
        ),
        title: escapeHtml(data.title || ''),
        description: escapeHtml(data.description || ''),
        message: escapeHtml(data.message || ''),
        testTitle: escapeHtml(study?.testTitle || data.testTitle || ''),
        testDescription: escapeHtml(
          study?.testDescription || data.testDescription || '',
        ),
        adminEmail: escapeHtml(adminEmail),
        adminName: escapeHtml(adminName),
      }
    }

    if (template === EMAIL_TEMPLATE.SESSION_INVITE) {
      return {
        title: escapeHtml(data.title || ''),
        description: escapeHtml(data.description || ''),
        studyTitle: escapeHtml(study?.testTitle || data.studyTitle || ''),
        testDescription: escapeHtml(
          study?.testDescription || data.studyDescription || '',
        ),
        sessionTitle: escapeHtml(data.sessionTitle || ''),
        sessionMessage: escapeHtml(data.sessionMessage || data.message || ''),
        scheduledAt: escapeHtml(data.scheduledAt || ''),
        invitedBy: escapeHtml(
          auth?.token?.name || auth?.token?.email || data.invitedBy || '',
        ),
        sessionLink: escapeHtml(
          assertSafeAppUrl(data.sessionLink || siteUrl, siteUrl),
        ),
      }
    }

    return {
      title: escapeHtml(data.title || ''),
      message: escapeHtml(data.message || ''),
      author: escapeHtml(
        auth?.token?.name || auth?.token?.email || data.author || '',
      ),
      actionText: escapeHtml(data.actionText || 'Go to RUXAILAB'),
      actionLink: escapeHtml(
        assertSafeAppUrl(data.actionLink || siteUrl, siteUrl),
      ),
    }
  }

  /**
   * @param {string} studyId
   * @param {string} uid
   * @returns {Promise<object>}
   */
  async loadAuthorizedStudy(studyId, uid) {
    const study = await this.studyRepository.get(studyId)
    const isSuperAdmin = await this.userRepository.isSuperAdmin(uid)

    assertStudyAccess(study, uid, isSuperAdmin, {
      allowedRoles: [ROLE.ADMIN, ROLE.MANAGER],
      message: 'Study manager access is required to send this email',
    })

    return { id: studyId, ...study }
  }

  /**
   * @param {string} recipient
   * @returns {Promise<string>}
   */
  async resolveRecipientName(recipient) {
    try {
      const user = await this.authRepository.getUserByEmail(recipient)
      return user?.displayName || 'User'
    } catch {
      return 'User'
    }
  }

  /**
   * @returns {string}
   */
  requireSiteUrl() {
    if (!this.env.SITE_URL) {
      fail('failed-precondition', 'SITE_URL is not configured')
    }
    return this.env.SITE_URL
  }

  /**
   * @param {{ to: string, subject: string, html: string }} message
   */
  async deliver(message) {
    try {
      await this.mailRepository.send(message)
    } catch {
      fail('internal', GENERIC_SEND_ERROR)
    }
  }
}
