import nodemailer from 'nodemailer'

/**
 * SMTP adapter that never resolves local files or remote attachment URLs.
 */
export class SmtpMailRepository {
  /**
   * @param {object} [env]
   */
  constructor(env = process.env) {
    this.env = env
  }

  /**
   * @returns {import('nodemailer').Transporter}
   */
  createTransport() {
    return nodemailer.createTransport({
      host: this.env.SMTP_HOST,
      port: Number(this.env.SMTP_PORT || 587),
      secure: this.env.SMTP_SECURE === 'true',
      disableFileAccess: true,
      disableUrlAccess: true,
      auth: {
        user: this.env.SMTP_USER,
        pass: this.env.SMTP_PASS,
      },
    })
  }

  /**
   * @param {{ to: string, subject: string, html: string }} message
   * @returns {Promise<void>}
   */
  async send(message) {
    const transporter = this.createTransport()
    await transporter.sendMail({
      from: {
        name: 'RUXAILAB',
        address: this.env.SMTP_USER || 'no-reply@ruxailab.com',
      },
      to: message.to,
      subject: message.subject,
      html: message.html,
      disableFileAccess: true,
      disableUrlAccess: true,
    })
  }
}
