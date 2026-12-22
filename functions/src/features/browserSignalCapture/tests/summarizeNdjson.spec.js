import { summarizeNdjson } from '../models/summarizeNdjson.js'

describe('summarizeNdjson', () => {
  it('counts clicks and moves and derives duration from meta', () => {
    const ndjson = [
      JSON.stringify({
        source: 'meta',
        sessionStartedAt: 1000,
        viewport: { w: 1280, h: 720 },
      }),
      JSON.stringify({ ts: 1100, source: 'input', action: 'move', x: 1, y: 2 }),
      JSON.stringify({ ts: 1200, source: 'browser', kind: 'click', x: 3, y: 4 }),
      JSON.stringify({ ts: 1500, source: 'browser', kind: 'mousemove', x: 5, y: 6 }),
    ].join('\n')

    expect(summarizeNdjson(ndjson)).toEqual({
      eventCount: 3,
      clickCount: 1,
      moveCount: 2,
      durationMs: 500,
      viewport: { w: 1280, h: 720 },
      sessionStartedAt: 1000,
    })
  })

  it('ignores malformed lines', () => {
    const ndjson = ['not-json', JSON.stringify({ ts: 1, action: 'down' })].join(
      '\n',
    )
    expect(summarizeNdjson(ndjson).eventCount).toBe(1)
    expect(summarizeNdjson(ndjson).clickCount).toBe(1)
  })
})
