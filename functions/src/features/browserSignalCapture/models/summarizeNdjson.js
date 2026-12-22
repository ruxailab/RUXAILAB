const VIEWPORT_DEFAULT = Object.freeze({ w: 1280, h: 720 })

/**
 * Build browserTrackingSummary from NDJSON text.
 *
 * @param {string} ndjson
 * @returns {{
 *   eventCount: number,
 *   clickCount: number,
 *   moveCount: number,
 *   durationMs: number,
 *   viewport: { w: number, h: number },
 *   sessionStartedAt: number|null
 * }}
 */
export function summarizeNdjson(ndjson) {
  const lines = String(ndjson || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

  let eventCount = 0
  let clickCount = 0
  let moveCount = 0
  let sessionStartedAt = null
  let lastTs = null
  let viewport = { ...VIEWPORT_DEFAULT }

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

    eventCount += 1
    const action = String(event.action || event.kind || '')
    if (action === 'click' || action === 'down') clickCount += 1
    if (action === 'move' || action === 'mousemove') moveCount += 1
    if (Number.isFinite(event.ts)) lastTs = event.ts
  }

  const start = sessionStartedAt ?? null
  const durationMs =
    start != null && lastTs != null && lastTs >= start ? lastTs - start : 0

  return {
    eventCount,
    clickCount,
    moveCount,
    durationMs,
    viewport,
    sessionStartedAt: start,
  }
}
