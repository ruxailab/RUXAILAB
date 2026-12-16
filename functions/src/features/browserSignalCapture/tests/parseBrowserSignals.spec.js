import { parseBrowserSignals } from '../models/parseBrowserSignals.js'

describe('parseBrowserSignals', () => {
  it('normalizes events, KPIs, timeline and heatmap points', () => {
    const ndjson = [
      JSON.stringify({
        source: 'meta',
        sessionStartedAt: 1000,
        viewport: { w: 1280, h: 720 },
      }),
      JSON.stringify({ ts: 1100, source: 'input', action: 'move', x: 10, y: 20 }),
      JSON.stringify({ ts: 1200, source: 'browser', kind: 'click', x: 30, y: 40 }),
      JSON.stringify({ ts: 1500, source: 'browser', kind: 'mousemove', x: 50, y: 60 }),
      JSON.stringify({ ts: 2600, source: 'input', action: 'down', x: 70, y: 80 }),
    ].join('\n')

    const result = parseBrowserSignals(ndjson)

    expect(result.summary).toEqual({
      eventCount: 4,
      clickCount: 2,
      moveCount: 2,
      durationMs: 1600,
      viewport: { w: 1280, h: 720 },
      sessionStartedAt: 1000,
    })
    expect(result.events).toHaveLength(4)
    expect(result.events[0]).toEqual({
      ts: 1100,
      type: 'move',
      x: 10,
      y: 20,
      tMs: 100,
    })
    expect(result.heatmap).toHaveLength(4)
    expect(result.heatmap[1]).toMatchObject({ x: 30, y: 40, type: 'click' })
    expect(result.timeline).toEqual([
      { tMs: 0, clicks: 1, moves: 2 },
      { tMs: 1000, clicks: 1, moves: 0 },
    ])
  })

  it('ignores malformed and non-coordinate events and defaults viewport', () => {
    const ndjson = [
      'not-json',
      JSON.stringify({ ts: 1, action: 'scroll' }),
      JSON.stringify({ ts: 2, action: 'click' }),
    ].join('\n')

    const result = parseBrowserSignals(ndjson)

    expect(result.summary.eventCount).toBe(2)
    expect(result.summary.clickCount).toBe(1)
    expect(result.summary.viewport).toEqual({ w: 1280, h: 720 })
    expect(result.heatmap).toEqual([])
  })
})
