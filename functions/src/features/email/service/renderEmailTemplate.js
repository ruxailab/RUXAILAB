import * as fs from 'fs'
import * as path from 'path'
import { fileURLToPath } from 'url'
import { EMAIL_TEMPLATE_FILE } from '../models/EmailTemplate.js'

const TEMPLATES_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../templates',
)

/**
 * Replaces {{placeholders}} in a mail template with already-sanitized values.
 *
 * @param {string} template
 * @param {Record<string, string>} values
 * @returns {string}
 */
export function renderEmailTemplate(template, values) {
  const fileName = EMAIL_TEMPLATE_FILE[template]
  const templatePath = path.join(TEMPLATES_DIR, fileName)
  let html = fs.readFileSync(templatePath, 'utf-8')

  for (const [key, value] of Object.entries(values)) {
    html = html.replace(new RegExp(`{{${key}}}`, 'g'), value ?? '')
  }

  return html
}
