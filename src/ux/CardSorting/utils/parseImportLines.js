const HEADER_NAMES = new Set([
  'title',
  'name',
  'card',
  'category',
  'cards',
  'categories',
])

const ALLOWED_IMPORT_EXTENSIONS = ['.csv', '.txt']

/**
 * Splits pasted text into unique item titles, one per non-empty line.
 * Existing titles and duplicates in the paste are skipped (case-insensitive).
 */
export function parseImportLines(text, existingTitles = []) {
  const seen = new Set(
    existingTitles
      .map((title) =>
        String(title || '')
          .trim()
          .toLowerCase(),
      )
      .filter(Boolean),
  )

  const titles = []
  let duplicates = 0

  String(text || '')
    .split(/\r?\n/)
    .forEach((line) => {
      const title = line.trim()
      if (!title) return

      const key = title.toLowerCase()
      if (seen.has(key)) {
        duplicates += 1
        return
      }

      seen.add(key)
      titles.push(title)
    })

  return { titles, duplicates }
}

export function isAllowedImportFile(file) {
  const name = String(file?.name || '').toLowerCase()
  return ALLOWED_IMPORT_EXTENSIONS.some((ext) => name.endsWith(ext))
}

export function extractFirstCsvCell(line) {
  const input = String(line || '')
  if (!input.trim()) return ''

  if (input.startsWith('"')) {
    let cell = ''
    for (let i = 1; i < input.length; i += 1) {
      const char = input[i]
      if (char === '"') {
        if (input[i + 1] === '"') {
          cell += '"'
          i += 1
          continue
        }
        break
      }
      cell += char
    }
    return cell.trim()
  }

  const commaIndex = input.indexOf(',')
  return (commaIndex === -1 ? input : input.slice(0, commaIndex)).trim()
}

function findClosingQuote(text, openingQuote) {
  let quote = text.indexOf('"', openingQuote + 1)
  while (quote !== -1 && text[quote + 1] === '"') {
    quote = text.indexOf('"', quote + 2)
  }
  if (quote === -1) return -1

  let end = quote + 1
  while (text[end] === ' ' || text[end] === '\t') end += 1
  if (
    end === text.length ||
    text[end] === ',' ||
    text[end] === '\n' ||
    (text[end] === '\r' && text[end + 1] === '\n')
  ) {
    return quote
  }
  return -1
}

function findCsvRecordEnd(text, recordStart) {
  for (let index = recordStart; index < text.length; index += 1) {
    const char = text[index]
    if (char === '\n') return index
    if (char !== '"') continue
    if (index !== recordStart && text[index - 1] !== ',') return -1

    index = findClosingQuote(text, index)
    if (index === -1) return -1
  }
  return text.length
}

function splitCsvRecords(text) {
  const records = []
  let recordStart = 0
  while (recordStart <= text.length) {
    let recordEnd = findCsvRecordEnd(text, recordStart)
    if (recordEnd === -1) {
      // Keep line-based recovery when the candidate record is malformed.
      const lineEnd = text.indexOf('\n', recordStart)
      recordEnd = lineEnd === -1 ? text.length : lineEnd
    }

    const hasCarriageReturn =
      text[recordEnd] === '\n' && text[recordEnd - 1] === '\r'
    const sliceEnd = hasCarriageReturn ? recordEnd - 1 : recordEnd
    records.push(text.slice(recordStart, sliceEnd))
    recordStart = recordEnd + 1
  }
  return records
}

export function normalizeImportFileText(text, filename = '') {
  const raw = String(text || '')
  if (!filename.toLowerCase().endsWith('.csv')) return raw

  const values = splitCsvRecords(raw.replace(/^\uFEFF/, '')).map((record) =>
    // The dialog passes one title per line to its preview and deduplication.
    extractFirstCsvCell(record).replace(/\r?\n/g, ' '),
  )
  const firstNonEmptyIndex = values.findIndex((value) => value)
  if (
    firstNonEmptyIndex >= 0 &&
    HEADER_NAMES.has(values[firstNonEmptyIndex].toLowerCase())
  ) {
    values.splice(firstNonEmptyIndex, 1)
  }

  return values.join('\n')
}

export function buildImportExampleCsv(type = 'card') {
  const isCategory = type === 'category'
  const rows = isCategory
    ? [
        ['title', 'description'],
        ['Navigation', 'Main menus and wayfinding'],
        ['Content', 'Articles and media'],
        ['Account', 'Profile and preferences'],
        ['Settings', 'App configuration'],
      ]
    : [
        ['title', 'description'],
        ['Home', 'Landing page'],
        ['Search', 'Find content'],
        ['Profile', 'User account'],
        ['Checkout', 'Complete purchase'],
      ]

  return {
    csv: `${rows.map((row) => row.join(',')).join('\n')}\n`,
    filename: isCategory
      ? 'card-sorting-categories-example.csv'
      : 'card-sorting-cards-example.csv',
  }
}
