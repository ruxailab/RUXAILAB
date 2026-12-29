import * as fs from 'fs'
import * as path from 'path'
import { fileURLToPath } from 'url'

const templatePath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../templates/passwordReset.html',
)

describe('passwordReset email template', () => {
  const html = fs.readFileSync(templatePath, 'utf-8')

  it('matches the verification email layout', () => {
    expect(html).toContain('Reset Your Password')
    expect(html).toContain('Hello {{userName}},')
    expect(html).toContain('Reset Password')
    expect(html).toContain('background-color: #00213f')
    expect(html).toContain('logo_full_white.svg')
    expect(html).toContain(
      'Button not working? Copy and paste this link into your',
    )
    expect(html).toContain('Privacy Policy')
    expect(html).toContain('Terms of Service')
    expect(html).toContain('href="{{resetLink}}"')
    expect(html).toContain('>{{resetLink}}</a')
  })
})
