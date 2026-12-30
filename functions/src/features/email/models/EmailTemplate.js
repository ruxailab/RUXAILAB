export const EMAIL_TEMPLATE = Object.freeze({
  PASSWORD_RESET: 'passwordReset',
  EMAIL_VERIFICATION: 'emailVerification',
  INVITE: 'invite',
  SESSION_INVITE: 'session-invite',
  MESSAGE: 'message',
})

export const EMAIL_TEMPLATES = Object.freeze(Object.values(EMAIL_TEMPLATE))

export const PUBLIC_EMAIL_TEMPLATES = Object.freeze([
  EMAIL_TEMPLATE.PASSWORD_RESET,
])

export const AUTHENTICATED_EMAIL_TEMPLATES = Object.freeze([
  EMAIL_TEMPLATE.EMAIL_VERIFICATION,
  EMAIL_TEMPLATE.INVITE,
  EMAIL_TEMPLATE.SESSION_INVITE,
  EMAIL_TEMPLATE.MESSAGE,
])

export const STUDY_EMAIL_TEMPLATES = Object.freeze([
  EMAIL_TEMPLATE.INVITE,
  EMAIL_TEMPLATE.SESSION_INVITE,
  EMAIL_TEMPLATE.MESSAGE,
])

export const EMAIL_SUBJECT = Object.freeze({
  [EMAIL_TEMPLATE.PASSWORD_RESET]: 'Password Reset',
  [EMAIL_TEMPLATE.EMAIL_VERIFICATION]: 'Verify Your Email Address',
  [EMAIL_TEMPLATE.INVITE]: 'You are invited to RUXAILAB',
  [EMAIL_TEMPLATE.SESSION_INVITE]: 'RUXAILAB session invitation',
  [EMAIL_TEMPLATE.MESSAGE]: 'New message from RUXAILAB',
})

export const EMAIL_TEMPLATE_FILE = Object.freeze({
  [EMAIL_TEMPLATE.PASSWORD_RESET]: 'passwordReset.html',
  [EMAIL_TEMPLATE.EMAIL_VERIFICATION]: 'emailVerification.html',
  [EMAIL_TEMPLATE.INVITE]: 'invitations.html',
  [EMAIL_TEMPLATE.SESSION_INVITE]: 'sessionInvite.html',
  [EMAIL_TEMPLATE.MESSAGE]: 'message.html',
})
