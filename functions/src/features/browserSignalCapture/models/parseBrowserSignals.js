const VIEWPORT_DEFAULT = Object.freeze({ w: 1280, h: 720 })

const CLICK_ACTIONS = new Set(['click', 'down', 'pointerdown', 'mousedown'])
const MOVE_ACTIONS = new Set(['move', 'mousemove', 'pointermove'])

/**
 * Parse NDJSON browser-signal capture text into normalized events and
 * researcher-facing analytics (KPIs, per-second series and heatmap points).
 *
 * Mirrors `summarizeNdjson` semantics for counts and duration, and keeps raw
 * coordinates only in normalized `x`/`y` pixels (no personal data).
 *
 * @param {string} ndjson
 * @returns {{
 *   summary: {
 *     eventCount: number,
 *     clickCount: number,
 *     moveCount: number,
 *     durationMs: number,
 *     viewport: { w: number, h: number },
 *     sessionStartedAt: number|null,
 *   },
 *   events: Array<{
 *     ts: number,
 *     type: 'click'|'move'|'other',
 *     x: number|null,
 *     y: number|null,
 *     tMs: number,
 *   }>,
 *   timeline: Array<{ tMs: number, clicks: number, moves: number }>,
 *   heatmap: Array<{ x: number, y: number, type: 'click'|'move', tMs: number }>,
 * }}
 */
export function parseBrowserSignals(ndjson) {
  const lines = String(ndjson || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

  let sessionStartedAt = null
  let viewport = { ...VIEWPORT_DEFAULT }
  const rawEvents = []

  for (const line of lines) {
    let event
    try {
      event = JSON.parse(line)
    } catch {
      continue
    }
    if (!event || typeof event !== 'object') continue

    if (event.source === 'meta') {
      if (Number.isFinite(event.sessionStartedAt)) {
        sessionStartedAt = event.sessionStartedAt
      }
      if (
        event.viewport &&
        Number.isFinite(event.viewport.w) &&
        Number.isFinite(event.viewport.h)
      ) {
        viewport = { w: event.viewport.w, h: event.viewport.h }
      }
      continue
    }

    const action = String(event.action || event.kind || '')
    const type = CLICK_ACTIONS.has(action)
      ? 'click'
      : MOVE_ACTIONS.has(action)
        ? 'move'
        : 'other'
    const ts = Number.isFinite(event.ts) ? event.ts : null
    const x = Number.isFinite(event.x) ? event.x : null
    const y = Number.isFinite(event.y) ? event.y : null
    if (ts == null) continue

    rawEvents.push({ ts, type, x, y })
  }

  const start = sessionStartedAt ?? rawEvents[0]?.ts ?? null
  const events = rawEvents.map((event) => ({
    ts: event.ts,
    type: event.type,
    x: event.x,
    y: event.y,
    tMs: start != null && event.ts >= start ? event.ts - start : 0,
  }))

  const clickCount = events.filter((event) => event.type === 'click').length
  const moveCount = events.filter((event) => event.type === 'move').length
  const lastTs = events.length ? events[events.length - 1].ts : null
  const durationMs =
    start != null && lastTs != null && lastTs >= start ? lastTs - start : 0

  // One bucket per second keeps the series bounded for long sessions.
  const buckets = new Map()
  for (const event of events) {
    const second = Math.floor(event.tMs / 1000)
    const bucket = buckets.get(second) || { tMs: second * 1000, clicks: 0, moves: 0 }
    if (event.type === 'click') bucket.clicks += 1
    if (event.type === 'move') bucket.moves += 1
    buckets.set(second, bucket)
  }
  const timeline = [...buckets.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, bucket]) => bucket)

  const heatmap = events
    .filter((event) => (event.type === 'click' || event.type === 'move') && event.x != null && event.y != null)
    .map((event) => ({
      x: event.x,
      y: event.y,
      type: event.type,
      tMs: event.tMs,
    }))

  return {
    summary: {
      eventCount: events.length,
      clickCount,
      moveCount,
      durationMs,
      viewport,
      sessionStartedAt: start,
    },
    events,
    timeline,
    heatmap,
  }
}
