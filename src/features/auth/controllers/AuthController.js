import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  signInAnonymously,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
} from 'firebase/auth'
import { auth } from '@/app/plugins/firebase'
import { FirebaseFunctionsController } from '@/app/plugins/firebase/FirebaseFunctionsService'
import EmailController from '@/shared/controllers/EmailController'
import { assertPasswordPolicy } from '@/features/auth/utils/passwordPolicy'

/**
 * Controller for authentication operations
 */
export default class AuthController {
  /**
   * Signs up a new user with email and password
   * @param {string} email - User email
   * @param {string} password - User password
   * @returns {Promise} - Firebase auth user credential
   */
  async signUp(email, password, rememberMe = true) {
    const normalizedEmail = email?.trim().toLowerCase()
    assertPasswordPolicy(password, normalizedEmail)

    await setPersistence(
      auth,
      rememberMe ? browserLocalPersistence : browserSessionPersistence,
    )
    return createUserWithEmailAndPassword(auth, normalizedEmail, password)
  }

  /**
   * Returns the anonymous account used to answer a study from a link that
   * does not require login, signing in anonymously if needed. Returns null
   * when a real account is already signed in.
   * @returns {Promise<import('firebase/auth').User|null>}
   */
  async anonymousParticipant() {
    if (auth.currentUser) {
      return auth.currentUser.isAnonymous ? auth.currentUser : null
    }
    // Per-tab session, like a sign-in without "Remember me".
    await setPersistence(auth, browserSessionPersistence)
    const credential = await signInAnonymously(auth)
    return credential.user
  }

  /**
   * Signs in a user with email and password
   * @param {string} email - User email
   * @param {string} password - User password
   * @returns {Promise} - Firebase auth user credential
   */
  async signIn(email, password, rememberMe = true) {
    await setPersistence(
      auth,
      rememberMe ? browserLocalPersistence : browserSessionPersistence,
    )
    return signInWithEmailAndPassword(auth, email, password)
  }

  /**
   * Signs in a user with Google
   * @returns {Promise} - Firebase auth user credential
   */
  async signInWithGoogle(rememberMe = true) {
    await setPersistence(
      auth,
      rememberMe ? browserLocalPersistence : browserSessionPersistence,
    )
    const provider = new GoogleAuthProvider()
    return signInWithPopup(auth, provider)
  }

  /**
   * Gets the current user
   * @returns {Object} - Current Firebase user
   */
  async getCurrentUser() {
    return auth.currentUser
  }

  /**
   * Signs out the current user
   * @returns {Promise} - Firebase auth signOut promise
   */
  async signOut() {
    return signOut(auth)
  }

  /**
   * Auto sign in with Firebase observer
   * @returns {Promise} - Current user or null
   */
  async autoSignIn() {
    return new Promise((resolve, reject) => {
      const unsubscribe = onAuthStateChanged(
        auth,
        (user) => {
          unsubscribe()
          resolve(user)
        },
        (error) => {
          unsubscribe()
          reject(error)
        },
      )
    })
  }
  /**
   * Sends an email and throws when it was not sent.
   * EmailController.send() reports failures through `success: false`
   * instead of throwing, so the result has to be checked here; otherwise the
   * caller would treat a failed send as a success.
   * @param {Object} payload - EmailController.send() payload
   * @returns {Promise<void>}
   */
  async sendEmailOrThrow(payload) {
    const emailController = new EmailController()
    const result = await emailController.send(payload)

    if (!result?.success) {
      throw new Error(result?.message || 'Email could not be sent')
    }
  }

  // Reset Password
  async resetPassword(email) {
    await this.sendEmailOrThrow({
      to: email,
      subject: 'Password Reset',
      template: 'passwordReset',
    })
  }

  /**
   * Deletes the authenticated user account and cleans up backend data.
   * @precondition Caller must reauthenticate the user before invoking
   * this method. This is handled by useDeleteAccount.js composable.
   * @param {Object} payload - Deletion payload
   * @param {Object} payload.user - Firebase auth user (already reauthenticated)
   * @returns {Promise}
   */
  async deleteAuth(payload) {
    const { user } = payload

    if (!user) throw new Error('No user provided')

    // Delete user from Firebase Auth
    await user.delete()

    // Call backend to clean up (non-blocking - don't fail if this errors)
    // User is already deleted from Firebase, so this is best-effort cleanup
    try {
      await this.deleteUserData(user.uid)
    } catch {
      // Don't throw - user deletion succeeded
    }
  }

  async deleteUserData(userId) {
    try {
      await FirebaseFunctionsController.callHttpsCallableFunction(
        'deleteAuth',
        { userId },
      )
    } catch (err) {
      throw err
    }
  }

  async sendVerificationEmail(email, userName) {
    await this.sendEmailOrThrow({
      to: email,
      subject: 'Verify Your Email Address',
      template: 'emailVerification',
      data: {
        userName: userName || email,
      },
    })
  }
}
