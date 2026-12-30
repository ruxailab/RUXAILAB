import { EMAIL_TEMPLATES } from '../models/EmailTemplate.js'

/**
 * Request validator document for the sendEmail callable.
 */
export const sendEmailValidator = {
  template: {
    type: 'string',
    required: true,
    enum: [...EMAIL_TEMPLATES],
  },
  to: { type: 'string', required: true },
  studyId: { type: 'string', required: false },
  subject: { type: 'string', required: false },
  data: { type: 'object', required: false },
}
