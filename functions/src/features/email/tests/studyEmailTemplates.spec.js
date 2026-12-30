import * as fs from 'fs'
import * as path from 'path'
import { fileURLToPath } from 'url'

const templatesDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../templates',
)

const readTemplate = (fileName) =>
  fs.readFileSync(path.join(templatesDir, fileName), 'utf-8')

describe('study email templates', () => {
  it.each([
    ['invitations.html', '{{invitationLink}}'],
    ['sessionInvite.html', '{{sessionLink}}'],
    ['message.html', '{{actionLink}}'],
  ])('matches the verification email layout in %s', (fileName, linkToken) => {
    const html = readTemplate(fileName)

    expect(html).toContain('background-color: #00213f')
    expect(html).toContain('logo_full_white.svg')
    expect(html).toContain(
      'Button not working? Copy and paste this link into your',
    )
    expect(html).toContain('Privacy Policy')
    expect(html).toContain('Terms of Service')
    expect(html).toContain(`href="${linkToken}"`)
    expect(html).not.toContain('background-color: #1976d2')
    expect(html).not.toContain('background: #1976d2')
    expect(html).not.toContain('background-color: #222222')
  })
})
