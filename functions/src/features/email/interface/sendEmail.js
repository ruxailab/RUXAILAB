import {
  admin,
  functions,
  validateRequest,
  mapHttpsError,
} from '../../../core/firebase/index.js'
import {
  FirestoreStudyRepository,
  FirestoreUserRepository,
} from '../../../shared/repositories/index.js'
import { EmailAuthRepository } from '../repositories/EmailAuthRepository.js'
import { SmtpMailRepository } from '../repositories/SmtpMailRepository.js'
import { SendEmailService } from '../service/SendEmailService.js'
import { sendEmailValidator } from '../validators/sendEmailValidator.js'

/**
 * Callable entry point for transactional emails.
 * passwordReset stays public; the service enforces auth for every other template.
 */
export const sendEmail = functions.onCall({
  middlewares: [
    mapHttpsError(functions, 'Error sending email'),
    validateRequest(sendEmailValidator),
  ],
  handler: async (request) => {
    const db = admin.firestore()
    const service = new SendEmailService({
      authRepository: new EmailAuthRepository(admin.auth()),
      mailRepository: new SmtpMailRepository(process.env),
      studyRepository: new FirestoreStudyRepository(db),
      userRepository: new FirestoreUserRepository(db),
      env: process.env,
    })

    return service.execute({
      auth: request.auth,
      input: request.data || {},
    })
  },
})
