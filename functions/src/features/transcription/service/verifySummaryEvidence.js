import {
  FINDING_CATEGORIES,
  MAX_EVIDENCE_PER_FINDING,
  MAX_FINDINGS,
} from './transcriptSummaryPrompt.js'
import { toText } from './transcriptSummaryInput.js'

const LIMITS = Object.freeze({
  overview: 1500,
  title: 120,
  detail: 600,
  quote: 300,
  limitations: 600,
})

const MIN_QUOTE_LENGTH = 3

/**
 * Lowercase, drop punctuation and collapse whitespace so a quote matches
 * the transcript despite small formatting differences.
 *
 * @param {string} text
 * @returns {string}
 */
export const normalizeForMatch = (text) =>
  String(text || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/**
 * @param {unknown} value
 * @param {number} max
 * @returns {string}
 */
const clip = (value, max) => toText(value).trim().slice(0, max)

/**
 * Searchable participant speech for one transcription. Segment offsets
 * let a match be mapped back to the time it was said.
 *
 * @param {object} transcription
 * @returns {{ text: string, offsets: Array<{ at: number, start: number }> }}
 */
export const buildSearchIndex = (transcription) => {
  const side = transcription?.evaluator || {}
  const segments = (side.segments || []).filter((segment) =>
    normalizeForMatch(segment?.text),
  )

  if (segments.length === 0) {
    return { text: normalizeForMatch(side.transcript), offsets: [] }
  }

  const offsets = []
  let text = ''
  for (const segment of segments) {
    if (text) text += ' '
    offsets.push({ at: text.length, start: Number(segment.start) || 0 })
    text += normalizeForMatch(segment.text)
  }
  return { text, offsets }
}

/**
 * @param {{ text: string, offsets: Array<{ at: number, start: number }> }} index
 * @param {string} quote
 * @returns {{ found: boolean, time: number|null }}
 */
export const locateQuote = (index, quote) => {
  const needle = normalizeForMatch(quote)
  if (needle.length < MIN_QUOTE_LENGTH) return { found: false, time: null }

  const position = index.text.indexOf(needle)
  if (position === -1) return { found: false, time: null }

  let time = null
  for (const offset of index.offsets) {
    if (offset.at > position) break
    time = offset.start
  }
  return { found: true, time }
}

/**
 * Keep the quotes of one finding that appear in the cited transcript,
 * without duplicates, up to the per-finding limit.
 *
 * @param {unknown} items - The finding's evidence from the model.
 * @param {(source: string) => { userDocId: string, taskId: string, index: object }|null} resolveSource
 * @returns {{ evidence: object[], dropped: number }}
 */
const verifyFindingEvidence = (items, resolveSource) => {
  const evidence = []
  const seen = new Set()
  let dropped = 0

  for (const item of Array.isArray(items) ? items : []) {
    if (evidence.length >= MAX_EVIDENCE_PER_FINDING) break
    const quote = clip(item?.quote, LIMITS.quote)
    const target = resolveSource(toText(item?.source).trim())
    const match = target ? locateQuote(target.index, quote) : null

    if (!match?.found) {
      dropped += 1
      continue
    }

    const key = `${target.userDocId}:${target.taskId}:${normalizeForMatch(quote)}`
    if (seen.has(key)) continue
    seen.add(key)
    evidence.push({
      userDocId: target.userDocId,
      taskId: target.taskId,
      quote,
      time: match.time,
    })
  }

  return { evidence, dropped }
}

/**
 * Normalise a model response and keep only quotes that appear word for
 * word in the cited participant's transcript.
 *
 * @param {object} params
 * @param {object} params.raw - Parsed model JSON.
 * @param {(source: string) => { userDocId: string, taskId: string, index: object }|null} params.resolveSource
 * @returns {{
 *   summary: { overview: string, findings: object[], limitations: string },
 *   droppedEvidence: number,
 * }}
 */
export const verifySummaryEvidence = ({ raw, resolveSource }) => {
  let droppedEvidence = 0
  const findings = []

  for (const finding of Array.isArray(raw?.findings) ? raw.findings : []) {
    if (findings.length >= MAX_FINDINGS) break
    const title = clip(finding?.title, LIMITS.title)
    const detail = clip(finding?.detail, LIMITS.detail)
    if (!title && !detail) continue

    const { evidence, dropped } = verifyFindingEvidence(
      finding?.evidence,
      resolveSource,
    )
    droppedEvidence += dropped

    findings.push({
      category: FINDING_CATEGORIES.includes(finding?.category)
        ? finding.category
        : 'other',
      title,
      detail,
      evidence,
    })
  }

  return {
    summary: {
      overview: clip(raw?.overview, LIMITS.overview),
      findings,
      limitations: clip(raw?.limitations, LIMITS.limitations),
    },
    droppedEvidence,
  }
}
