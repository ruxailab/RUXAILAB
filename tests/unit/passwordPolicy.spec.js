import {
  getPasswordIssues,
  getPasswordRequirements,
} from '@/features/auth/utils/passwordPolicy'

describe('passwordPolicy', () => {
  it('accepts a password that meets all rules', () => {
    expect(getPasswordIssues('CorrectHorse9!', 'researcher@example.com')).toEqual(
      [],
    )
  })

  it('reports the first missing basic requirement before contextual rules', () => {
    expect(getPasswordIssues('short', 'short@example.com')[0]).toBe(
      'passwordValidate',
    )
    expect(getPasswordIssues('', 'person@example.com')[0]).toBe(
      'passwordRequired',
    )
  })

  it('requires a digit as shown by the password strength meter', () => {
    expect(getPasswordIssues('StrongPassword!', 'person@example.com')).toContain(
      'passwordNumber',
    )
  })

  it('rejects case-insensitive words from the email local part', () => {
    expect(getPasswordIssues('BOBStrong9!', 'bob.smith@example.com')).toContain(
      'passwordContainsEmail',
    )
    expect(
      getPasswordIssues('AlexMorgan9!', 'alex.morgan@example.com'),
    ).toContain('passwordContainsEmail')
  })

  it('does not compare words from the email domain', () => {
    expect(getPasswordIssues('MailService9!', 'person@mail.com')).not.toContain(
      'passwordContainsEmail',
    )
  })

  it.each(['111', '1234', '4321', '1212'])('rejects predictable digits: %s', (digits) => {
    expect(getPasswordIssues(`StrongPass${digits}!`, 'person@example.com')).toContain(
      'passwordNumberPattern',
    )
  })

  it('allows a non-sequential year-like number', () => {
    expect(getPasswordIssues('StrongPass2026!', 'person@example.com')).not.toContain(
      'passwordNumberPattern',
    )
  })

  it('uses the same requirements for the meter and validation', () => {
    const password = 'StrongPass123!'
    const requirements = getPasswordRequirements(password, 'person@example.com')

    expect(requirements.filter(({ met }) => !met).map(({ key }) => key)).toEqual(
      getPasswordIssues(password, 'person@example.com'),
    )
  })
})
