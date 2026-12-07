const MIN_PASSWORD_LENGTH = 8
const EMAIL_PART_MIN_LENGTH = 3
const EMAIL_LOCAL_PART_PATTERN_MIN_LENGTH = 4
const PASSWORD_SYMBOL_PATTERN = /[!@#$%^&*(),.?":{}|<>]/

const hasRepeatedDigitPattern = (digits) => {
  for (let patternLength = 1; patternLength <= Math.floor(digits.length / 2); patternLength += 1) {
    for (
      let start = 0;
      start + patternLength * 2 <= digits.length;
      start += 1
    ) {
      const pattern = digits.slice(start, start + patternLength)
      if (digits.slice(start + patternLength).startsWith(pattern)) return true
    }
  }

  return false
}

const hasSequentialDigitPattern = (digits) => {
  let runLength = 1
  let direction = 0

  for (let index = 1; index < digits.length; index += 1) {
    const difference = Number(digits[index]) - Number(digits[index - 1])
    const nextDirection = difference === 1 || difference === -1 ? difference : 0

    if (nextDirection !== 0 && nextDirection === direction) {
      runLength += 1
    } else {
      runLength = nextDirection === 0 ? 1 : 2
      direction = nextDirection
    }

    if (runLength >= 3) return true
  }

  return false
}

const containsEmailPart = (password, email) => {
  const localPart = String(email || '').split('@')[0].toLowerCase()
  if (!localPart) return false

  const passwordLower = password.toLowerCase()
  const normalizedLocalPart = localPart.replace(/[^a-z0-9]/g, '')
  const parts = localPart.match(/[a-z0-9]+/g) || []
  const candidates = parts.filter((part) => part.length >= EMAIL_PART_MIN_LENGTH)
  const passwordWords = passwordLower.match(/[a-z]{3,}/g) || []
  const joinedLocalPart = normalizedLocalPart

  if (joinedLocalPart.length >= EMAIL_LOCAL_PART_PATTERN_MIN_LENGTH) {
    candidates.push(joinedLocalPart)
  }

  return (
    passwordWords.some((word) => normalizedLocalPart.includes(word)) ||
    candidates.some((part) => passwordLower.includes(part))
  )
}

const hasPredictableDigitPattern = (password) =>
  (password.match(/\d+/g) || []).some(
    (digits) =>
      hasRepeatedDigitPattern(digits) || hasSequentialDigitPattern(digits),
  )

/**
 * Return the password requirements and whether each one is satisfied.
 * Keep this policy shared by signup, password changes, and the strength UI.
 *
 * @param {string} password
 * @param {string} [email]
 * @returns {{ key: string, labelKey: string, met: boolean }[]}
 */
export function getPasswordRequirements(password = '', email = '') {
  const value = typeof password === 'string' ? password : ''

  return [
    {
      key: 'passwordValidate',
      labelKey: 'profile.passwordMinLength',
      met: value.length >= MIN_PASSWORD_LENGTH,
    },
    {
      key: 'passwordNumber',
      labelKey: 'errors.passwordNumber',
      met: /\d/.test(value),
    },
    {
      key: 'passwordUppercase',
      labelKey: 'profile.passwordUppercase',
      met: /[A-Z]/.test(value),
    },
    {
      key: 'passwordSymbol',
      labelKey: 'profile.passwordSymbol',
      met: PASSWORD_SYMBOL_PATTERN.test(value),
    },
    {
      key: 'passwordContainsEmail',
      labelKey: 'errors.passwordContainsEmail',
      met: !containsEmailPart(value, email),
    },
    {
      key: 'passwordNumberPattern',
      labelKey: 'errors.passwordNumberPattern',
      met: !hasPredictableDigitPattern(value),
    },
  ]
}

/**
 * Return translated-validation keys for all unmet password requirements.
 *
 * @param {string} password
 * @param {string} [email]
 * @returns {string[]}
 */
export function getPasswordIssues(password = '', email = '') {
  const value = typeof password === 'string' ? password : ''
  const requirements = getPasswordRequirements(value, email)
  const issues = requirements
    .filter((requirement) => !requirement.met)
    .map((requirement) => requirement.key)

  return value ? issues : ['passwordRequired', ...issues]
}

/**
 * Throw a structured error when a password violates this application's policy.
 * Call this in auth controllers as well as the UI so callers cannot skip the
 * policy by invoking an action without going through the form.
 *
 * @param {string} password
 * @param {string} [email]
 */
export function assertPasswordPolicy(password, email = '') {
  const issue = getPasswordIssues(password, email)[0]
  if (!issue) return

  const error = new Error(issue)
  error.code = 'auth/password-policy'
  error.passwordIssue = issue
  throw error
}
