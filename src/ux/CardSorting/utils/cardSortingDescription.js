/**
 * Shared helpers for normalizing Card Sorting card and category descriptions.
 * Handles HTML strings produced by Quill (`content-type="html"`) as well as
 * legacy Quill Delta objects (`{ ops: [...] }`) saved before `content-type` was set.
 */

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

const escapeHtml = (text) =>
  text.replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP[char])

const deltaToPlainText = (delta) => {
  if (!delta || typeof delta !== 'object' || !Array.isArray(delta.ops)) {
    return ''
  }
  return delta.ops
    .map((op) => (typeof op?.insert === 'string' ? op.insert : ''))
    .join('')
}

/**
 * Extracts readable plain text from an HTML string or legacy Quill Delta object.
 *
 * @param {string|Object|null|undefined} value
 * @returns {string}
 */
export function extractCardSortingPlainDescription(value) {
  if (!value) return ''

  if (typeof value === 'object' && Array.isArray(value.ops)) {
    return deltaToPlainText(value).replace(/\s+/g, ' ').trim()
  }

  if (typeof value !== 'string') return ''

  const spacedHtml = value.replace(
    /<(?:\/(?:p|div|li|h[1-6]|blockquote)|br\s*\/?)>/gi,
    ' $&',
  )

  if (typeof document !== 'undefined') {
    const template = document.createElement('template')
    template.innerHTML = spacedHtml
    return (template.content.textContent || '').replace(/\s+/g, ' ').trim()
  }

  return spacedHtml
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Normalizes a card/category description to an HTML string (or `''` when empty),
 * converting legacy Quill Delta objects into safe paragraph HTML.
 *
 * @param {string|Object|null|undefined} value
 * @returns {string}
 */
export function normalizeCardSortingDescriptionHtml(value) {
  if (!value) return ''

  if (typeof value === 'string') {
    return extractCardSortingPlainDescription(value) ? value : ''
  }

  if (typeof value === 'object' && Array.isArray(value.ops)) {
    const text = deltaToPlainText(value).trim()
    if (!text) return ''

    return text
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => `<p>${escapeHtml(line)}</p>`)
      .join('')
  }

  return ''
}
