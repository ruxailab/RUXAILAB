/**
 * Adapter for Firebase Authentication email action links.
 */
export class EmailAuthRepository {
  /**
   * @param {import('firebase-admin').auth.Auth} auth
   */
  constructor(auth) {
    this.auth = auth
  }

  /**
   * @param {string} email
   * @param {object} actionCodeSettings
   * @returns {Promise<string>}
   */
  generatePasswordResetLink(email, actionCodeSettings) {
    return this.auth.generatePasswordResetLink(email, actionCodeSettings)
  }

  /**
   * @param {string} email
   * @param {object} actionCodeSettings
   * @returns {Promise<string>}
   */
  generateEmailVerificationLink(email, actionCodeSettings) {
    return this.auth.generateEmailVerificationLink(email, actionCodeSettings)
  }

  /**
   * @param {string} email
   * @returns {Promise<import('firebase-admin').auth.UserRecord>}
   */
  getUserByEmail(email) {
    return this.auth.getUserByEmail(email)
  }
}
