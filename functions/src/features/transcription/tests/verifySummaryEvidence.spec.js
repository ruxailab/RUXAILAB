import {
  MAX_EVIDENCE_PER_FINDING,
  MAX_FINDINGS,
} from '../service/transcriptSummaryPrompt.js'
import {
  buildSearchIndex,
  locateQuote,
  normalizeForMatch,
  verifySummaryEvidence,
} from '../service/verifySummaryEvidence.js'

const index = buildSearchIndex({
  evaluator: {
    transcript: 'ignored when segments exist',
    segments: [
      { start: 3, end: 6, text: "I can't find the checkout button." },
      { start: 12, end: 15, text: '   ' },
      { start: 20, end: 24, text: 'Oh, there it is. Nice colours!' },
    ],
  },
})

const resolveSource = (source) =>
  source === 'P1-T1' ? { userDocId: 'user-a', taskId: '0', index } : null

const finding = (overrides = {}) => ({
  category: 'pain_point',
  title: 'Checkout is hard to find',
  detail: 'One participant looked for the button.',
  evidence: [],
  ...overrides,
})

describe('normalizeForMatch', () => {
  it('ignores case, punctuation and extra spaces', () => {
    expect(normalizeForMatch("  I CAN'T   find…  it! ")).toBe('i can t find it')
    expect(normalizeForMatch(null)).toBe('')
  })
})

describe('buildSearchIndex and locateQuote', () => {
  it('returns the start time of the segment the quote begins in', () => {
    expect(locateQuote(index, 'there it is')).toEqual({ found: true, time: 20 })
    expect(locateQuote(index, 'checkout button')).toEqual({ found: true, time: 3 })
  })

  it('matches a quote that spans two segments', () => {
    expect(locateQuote(index, 'checkout button. Oh, there')).toEqual({
      found: true,
      time: 3,
    })
  })

  it('rejects paraphrases and very short quotes', () => {
    expect(locateQuote(index, 'I could not find the checkout')).toEqual({
      found: false,
      time: null,
    })
    expect(locateQuote(index, 'Oh')).toEqual({ found: false, time: null })
  })

  it('uses the full transcript when there are no segments', () => {
    const plain = buildSearchIndex({
      evaluator: { transcript: 'The menu was confusing', segments: [] },
    })

    expect(locateQuote(plain, 'menu was confusing')).toEqual({
      found: true,
      time: null,
    })
  })
})

describe('verifySummaryEvidence', () => {
  it('keeps exact quotes with their time and drops the rest', () => {
    const { summary, droppedEvidence } = verifySummaryEvidence({
      raw: {
        overview: ' Mostly smooth. ',
        findings: [
          finding({
            evidence: [
              { source: 'P1-T1', quote: "I can't find the checkout button" },
              { source: 'P1-T1', quote: 'The checkout was invisible' },
              { source: 'P9-T1', quote: 'there it is' },
              { source: 'P1-T1', quote: 'Oh' },
            ],
          }),
        ],
        limitations: 'Only one participant.',
      },
      resolveSource,
    })

    expect(droppedEvidence).toBe(3)
    expect(summary).toEqual({
      overview: 'Mostly smooth.',
      findings: [
        {
          category: 'pain_point',
          title: 'Checkout is hard to find',
          detail: 'One participant looked for the button.',
          evidence: [
            {
              userDocId: 'user-a',
              taskId: '0',
              quote: "I can't find the checkout button",
              time: 3,
            },
          ],
        },
      ],
      limitations: 'Only one participant.',
    })
  })

  it('removes duplicate quotes without counting them as dropped', () => {
    const { summary, droppedEvidence } = verifySummaryEvidence({
      raw: {
        findings: [
          finding({
            evidence: [
              { source: 'P1-T1', quote: 'there it is' },
              { source: 'P1-T1', quote: 'There it is!' },
            ],
          }),
        ],
      },
      resolveSource,
    })

    expect(summary.findings[0].evidence).toHaveLength(1)
    expect(droppedEvidence).toBe(0)
  })

  it('maps unknown categories to other and skips empty findings', () => {
    const { summary } = verifySummaryEvidence({
      raw: {
        findings: [
          finding({ category: 'bug' }),
          finding({ title: '  ', detail: '' }),
        ],
      },
      resolveSource,
    })

    expect(summary.findings).toHaveLength(1)
    expect(summary.findings[0].category).toBe('other')
  })

  it('caps findings, quotes per finding and text length', () => {
    const evidence = Array.from({ length: 6 }, () => ({
      source: 'P1-T1',
      quote: 'nice colours',
    }))
    evidence.push(
      { source: 'P1-T1', quote: 'there it is' },
      { source: 'P1-T1', quote: 'checkout button' },
      { source: 'P1-T1', quote: 'find the checkout' },
      { source: 'P1-T1', quote: 'oh there it' },
    )

    const { summary } = verifySummaryEvidence({
      raw: {
        overview: 'o'.repeat(5000),
        findings: Array.from({ length: MAX_FINDINGS + 5 }, () =>
          finding({ title: 't'.repeat(500), evidence }),
        ),
      },
      resolveSource,
    })

    expect(summary.overview).toHaveLength(1500)
    expect(summary.findings).toHaveLength(MAX_FINDINGS)
    expect(summary.findings[0].title).toHaveLength(120)
    expect(summary.findings[0].evidence).toHaveLength(MAX_EVIDENCE_PER_FINDING)
  })

  it('returns an empty summary for a malformed response', () => {
    expect(verifySummaryEvidence({ raw: null, resolveSource })).toEqual({
      summary: { overview: '', findings: [], limitations: '' },
      droppedEvidence: 0,
    })
    expect(
      verifySummaryEvidence({ raw: { findings: 'none' }, resolveSource }).summary
        .findings,
    ).toEqual([])
  })
})
