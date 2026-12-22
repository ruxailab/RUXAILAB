import {
  admin,
  functions,
  requireAuth,
  validateRequest,
  mapHttpsError,
} from '../../../core/firebase/index.js'
import { mintBrowserSignalTokenValidator } from '../validators/browserSignalValidators.js'
import { buildBrowserSignalCaptureServiceFromAdmin } from '../service/buildBrowserSignalCaptureService.js'

/**
 * Authenticated unmoderated participant mints a short-lived capture token.
 */
export const mintBrowserSignalToken = functions.onCall({
  middlewares: [
    mapHttpsError(functions, 'Mint browser signal token failed'),
    requireAuth,
    validateRequest(mintBrowserSignalTokenValidator),
  ],
  handler: async (request) => {
    const service = buildBrowserSignalCaptureServiceFromAdmin(admin)
    return service.mint({
      uid: request.auth?.uid || null,
      input: request.data || {},
    })
  },
})
