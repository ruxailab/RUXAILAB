import { formatTime } from '@/shared/utils/timeUtils'

/**
 * Build researcher-facing KPIs from parsed browser-signals data.
 *
 * @param {object} signals Result of getBrowserSignals.
 * @returns {Array<{ key: string, labelKey: string, value: string, icon: string }>}
 */
const DURATION_PROGRESS_CAP_MS = 300_000

/**
 * Summary metric cards aligned with sentiment analysis panels:
 * label, value, progress (0–100), color, icon.
 *
 * @param {object} signals
 * @returns {Array<{ key: string, labelKey: string, value: string, progress: number, color: string, icon: string, dominantTypeKey?: string, dominantPercent?: number }>}
 */
export function buildBrowserTrackingSummaryMetrics(signals) {
  const summary = signals?.summary || {}
  const moves = summary.moveCount ?? 0
  const clicks = summary.clickCount ?? 0
  const durationMs = summary.durationMs ?? 0
  const mixTotal = moves + clicks || 1
  const moveShare = Math.round((moves / mixTotal) * 100)
  const clickShare = Math.round((clicks / mixTotal) * 100)
  const dominantMoves = moveShare >= clickShare
  const dominantShare = dominantMoves ? moveShare : clickShare
  const durationProgress = Math.min(
    100,
    Math.round((durationMs / DURATION_PROGRESS_CAP_MS) * 100),
  )

  return [
    {
      key: 'dominant',
      labelKey: 'analytics.browserTracking.dominantInteraction',
      dominantTypeKey: dominantMoves
        ? 'analytics.browserTracking.moves'
        : 'analytics.browserTracking.clicks',
      dominantPercent: dominantShare,
      value: '',
      progress: dominantShare,
      color: 'amber-darken-2',
      icon: 'mdi-gesture-tap',
    },
    {
      key: 'moves',
      labelKey: 'analytics.browserTracking.moves',
      value: `${moveShare}%`,
      progress: moveShare,
      color: '#2196f3',
      icon: 'mdi-cursor-move',
    },
    {
      key: 'clicks',
      labelKey: 'analytics.browserTracking.clicks',
      value: `${clickShare}%`,
      progress: clickShare,
      color: '#fb5c6c',
      icon: 'mdi-cursor-default-click-outline',
    },
    {
      key: 'duration',
      labelKey: 'analytics.browserTracking.duration',
      value: formatTime(durationMs / 1000),
      progress: durationProgress,
      color: 'primary',
      icon: 'mdi-timer-outline',
    },
  ]
}

/**
 * Distribution bars (moves vs clicks share), same pattern as text sentiment.
 *
 * @param {object} signals
 * @returns {Array<{ labelKey: string, value: number, color: string }>}
 */
export function buildInteractionDistributionBars(signals) {
  const summary = signals?.summary || {}
  const moves = summary.moveCount ?? 0
  const clicks = summary.clickCount ?? 0
  const total = moves + clicks
  if (!total) {
    return [
      {
        labelKey: 'analytics.browserTracking.moves',
        value: 0,
        color: '#2196f3',
      },
      {
        labelKey: 'analytics.browserTracking.clicks',
        value: 0,
        color: '#fb5c6c',
      },
    ]
  }
  return [
    {
      labelKey: 'analytics.browserTracking.moves',
      value: Math.round((moves / total) * 100),
      color: '#2196f3',
    },
    {
      labelKey: 'analytics.browserTracking.clicks',
      value: Math.round((clicks / total) * 100),
      color: '#fb5c6c',
    },
  ]
}

/**
 * Grouped bar chart data for activity over task time (downsamples long sessions).
 *
 * @param {object} signals
 * @param {object} labels Chart dataset labels (moves, clicks).
 * @param {number} maxBuckets Max number of time windows on the X axis.
 */
export function buildActivityTimelineChart(signals, labels = {}, maxBuckets = 18) {
  const timeline = signals?.timeline || []
  if (!timeline.length) {
    return {
      labels: [],
      datasets: [
        {
          label: labels.moves || 'Moves',
          data: [],
          backgroundColor: 'rgba(33, 150, 243, 0.55)',
          borderColor: '#2196f3',
          borderWidth: 1,
          borderRadius: 3,
        },
        {
          label: labels.clicks || 'Clicks',
          data: [],
          backgroundColor: 'rgba(251, 92, 108, 0.55)',
          borderColor: '#fb5c6c',
          borderWidth: 1,
          borderRadius: 3,
        },
      ],
      bucketSeconds: 1,
    }
  }

  if (timeline.length <= maxBuckets) {
    return {
      ...buildTimelineChartData(signals, labels),
      bucketSeconds: 1,
    }
  }

  const step = Math.ceil(timeline.length / maxBuckets)
  const chartLabels = []
  const moves = []
  const clicks = []
  let bucketSeconds = 1

  for (let i = 0; i < timeline.length; i += step) {
    const chunk = timeline.slice(i, i + step)
    const startSec = chunk[0].tMs / 1000
    const endSec = (chunk[chunk.length - 1].tMs + 999) / 1000
    bucketSeconds = Math.max(1, Math.round(endSec - startSec) || step)
    const startLabel = formatTime(startSec)
    const endLabel = formatTime(endSec)
    chartLabels.push(
      startLabel === endLabel ? startLabel : `${startLabel}–${endLabel}`,
    )
    moves.push(chunk.reduce((sum, point) => sum + point.moves, 0))
    clicks.push(chunk.reduce((sum, point) => sum + point.clicks, 0))
  }

  return {
    labels: chartLabels,
    datasets: [
      {
        label: labels.moves || 'Moves',
        data: moves,
        backgroundColor: 'rgba(33, 150, 243, 0.55)',
        borderColor: '#2196f3',
        borderWidth: 1,
        borderRadius: 3,
      },
      {
        label: labels.clicks || 'Clicks',
        data: clicks,
        backgroundColor: 'rgba(251, 92, 108, 0.55)',
        borderColor: '#fb5c6c',
        borderWidth: 1,
        borderRadius: 3,
      },
    ],
    bucketSeconds,
  }
}

/**
 * Short insights alerters for the browser-tracking panel.
 *
 * @param {object} signals
 * @returns {Array<{ type: string, color: string, icon: string, textKey: string, params: object }>}
 */
export function buildBrowserTrackingInsights(signals) {
  const summary = signals?.summary || {}
  const moves = summary.moveCount ?? 0
  const clicks = summary.clickCount ?? 0
  const total = moves + clicks
  if (!total) {
    return [
      {
        type: 'info',
        color: 'blue-grey',
        icon: 'mdi-information-outline',
        textKey: 'analytics.browserTracking.insightNoActivity',
        params: {},
      },
    ]
  }
  const clickShare = Math.round((clicks / total) * 100)
  const moveShare = Math.round((moves / total) * 100)
  if (clickShare >= 60) {
    return [
      {
        type: 'success',
        color: '#fb5c6c',
        icon: 'mdi-cursor-default-click-outline',
        textKey: 'analytics.browserTracking.insightClicksHeavy',
        params: { percent: clickShare },
      },
    ]
  }
  if (moveShare >= 60) {
    return [
      {
        type: 'info',
        color: '#2196f3',
        icon: 'mdi-cursor-move',
        textKey: 'analytics.browserTracking.insightMovesHeavy',
        params: { percent: moveShare },
      },
    ]
  }
  return [
    {
      type: 'info',
      color: 'primary',
      icon: 'mdi-shuffle-variant',
      textKey: 'analytics.browserTracking.insightBalanced',
      params: { moves: moveShare, clicks: clickShare },
    },
  ]
}

/** @deprecated Use {@link buildBrowserTrackingSummaryMetrics}. */
export function buildBrowserTrackingKpis(signals) {
  return buildBrowserTrackingSummaryMetrics(signals)
}

/**
 * Chart.js bar data for the per-second clicks/moves timeline.
 *
 * @param {object} signals Result of getBrowserSignals.
 * @param {object} labels Translation labels.
 * @returns {{ labels: string[], datasets: object[] }}
 */
export function buildTimelineChartData(signals, labels = {}) {
  const timeline = signals?.timeline || []
  return {
    labels: timeline.map((point) => formatTime(point.tMs / 1000)),
    datasets: [
      {
        label: labels.moves || 'Moves',
        data: timeline.map((point) => point.moves),
        backgroundColor: 'rgba(33, 150, 243, 0.55)',
        borderColor: '#2196f3',
        borderWidth: 1,
        borderRadius: 3,
      },
      {
        label: labels.clicks || 'Clicks',
        data: timeline.map((point) => point.clicks),
        backgroundColor: 'rgba(251, 92, 108, 0.55)',
        borderColor: '#fb5c6c',
        borderWidth: 1,
        borderRadius: 3,
      },
    ],
  }
}

/**
 * Chart.js bar data for comparing participants/tasks by moves and clicks.
 *
 * @param {Array<{ name: string, moveCount: number, clickCount: number }>} rows
 * @param {object} labels Translation labels.
 * @returns {{ labels: string[], datasets: object[] }}
 */
export function buildComparisonChartData(rows, labels = {}) {
  const entries = Array.isArray(rows) ? rows : []
  return {
    labels: entries.map((row) => row.name),
    datasets: [
      {
        label: labels.moves || 'Moves',
        data: entries.map((row) => row.moveCount),
        backgroundColor: 'rgba(33, 150, 243, 0.55)',
        borderColor: '#2196f3',
        borderWidth: 1,
        borderRadius: 3,
      },
      {
        label: labels.clicks || 'Clicks',
        data: entries.map((row) => row.clickCount),
        backgroundColor: 'rgba(251, 92, 108, 0.55)',
        borderColor: '#fb5c6c',
        borderWidth: 1,
        borderRadius: 3,
      },
    ],
  }
}

/**
 * Chart.js bar data for a duration distribution (seconds buckets).
 *
 * @param {number[]} durationsMs
 * @param {object} labels Translation labels.
 * @returns {{ labels: string[], datasets: object[] }}
 */
export function buildDurationChartData(durationsMs, labels = {}) {
  const values = (Array.isArray(durationsMs) ? durationsMs : []).filter(
    (value) => Number.isFinite(value) && value >= 0,
  )
  const buckets = [
    { label: '< 30s', min: 0, max: 30_000 },
    { label: '30-60s', min: 30_000, max: 60_000 },
    { label: '1-2m', min: 60_000, max: 120_000 },
    { label: '2-5m', min: 120_000, max: 300_000 },
    { label: '> 5m', min: 300_000, max: Infinity },
  ]
  const counts = buckets.map(
    (bucket) =>
      values.filter((value) => value >= bucket.min && value < bucket.max).length,
  )
  return {
    labels: buckets.map((bucket) => bucket.label),
    datasets: [
      {
        label: labels.participants || 'Participants',
        data: counts,
        backgroundColor: 'rgba(156, 39, 176, 0.45)',
        borderColor: '#9c27b0',
        borderWidth: 1,
        borderRadius: 3,
      },
    ],
  }
}

/**
 * Normalize heatmap points into the shape consumed by the canvas renderer.
 *
 * @param {object} signals Result of getBrowserSignals.
 * @returns {Array<{ x: number, y: number, type: string, tMs: number }>}
 */
/**
 * Time-ordered pointer samples for playback path overlay (normalized coords).
 *
 * @param {object} signals
 * @returns {Array<{ x: number, y: number, type: string, tMs: number }>}
 */
export function buildPlaybackPathPoints(signals) {
  return buildHeatmapPoints(signals)
    .filter((point) => point.type === 'move' || point.type === 'click')
    .sort((a, b) => a.tMs - b.tMs)
}

export function buildHeatmapPoints(signals) {
  const points = signals?.heatmap || []
  const viewport = signals?.summary?.viewport || {}
  const vw = Number(viewport.w) > 0 ? Number(viewport.w) : 1280
  const vh = Number(viewport.h) > 0 ? Number(viewport.h) : 720

  return points.map((point) => {
    const rawX = Number(point.x)
    const rawY = Number(point.y)
    const normalized =
      rawX <= 1 && rawY <= 1 && rawX >= 0 && rawY >= 0
    return {
      x: normalized ? rawX : rawX / vw,
      y: normalized ? rawY : rawY / vh,
      type: point.type,
      tMs: point.tMs || 0,
    }
  })
}

/**
 * Summarize browserTrackingSummary values stored on participant tasks without
 * fetching NDJSON (used by the aggregate tab and the comparison chart).
 *
 * @param {object} answersByUser visibleUserAnswers map.
 * @param {number} taskIndex Selected task index.
 * @returns {Array<{ name: string, moveCount: number, clickCount: number, durationMs: number }>}
 */
export function collectTaskSummaries(answersByUser, taskIndex) {
  return Object.values(answersByUser || {}).flatMap((answer) => {
    const task = answer?.tasks?.[taskIndex] ?? answer?.tasks?.[String(taskIndex)]
    const summary = task?.browserTrackingSummary
    if (!summary) return []
    return [
      {
        name: answer.fullName || answer.email || answer.userDocId || 'Participant',
        moveCount: summary.moveCount ?? 0,
        clickCount: summary.clickCount ?? 0,
        durationMs: summary.durationMs ?? 0,
      },
    ]
  })
}
