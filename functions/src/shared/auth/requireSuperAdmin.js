import { admin } from '../../core/firebase/index.js'
import { fail } from '../../core/errors.js'
import { FirestoreUserRepository } from '../repositories/index.js'

/**
 * Ensures the authenticated callable caller is a Platform Super Admin.
 * Must run after `requireAuth` in the middleware chain.
 *
 * @param {object} request
 * @param {() => Promise<unknown>} next
 * @returns {Promise<unknown>}
 */
export async function requireSuperAdmin(request, next) {
  const isSuperAdmin = await new FirestoreUserRepository(
    admin.firestore(),
  ).isSuperAdmin(request.auth.uid)

  if (!isSuperAdmin) {
    fail('permission-denied', 'Platform Super Admin is required')
  }

  return next()
}
