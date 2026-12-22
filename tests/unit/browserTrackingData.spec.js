import {
  buildActivityTimelineChart,
  buildComparisonChartData,
  buildDurationChartData,
  buildHeatmapPoints,
  buildPlaybackPathPoints,
  buildBrowserTrackingSummaryMetrics,
  buildTimelineChartData,
  collectTaskSummaries,
} from '@/ux/UserTest/utils/browserTrackingData'

const signals = {
  summary: {
    eventCount: 3,
    clickCount: 1,
    moveCount: 2,
    durationMs: 65000,
    viewport: { w: 1024, h: 768 },
    sessionStartedAt: 1000,
  },
  events: [],
  timeline: [
    { tMs: 0, clicks: 1, moves: 1 },
    { tMs: 1000, clicks: 0, moves: 1 },
  ],
  heatmap: [
    { x: 10, y: 20, type: 'click', tMs: 100 },
    { x: 30, y: 40, type: 'move', tMs: 200 },
  ],
}

describe('browser tracking data helpers', () => {
  it('builds sentiment-style summary metrics from the parsed summary', () => {
    const metrics = buildBrowserTrackingSummaryMetrics(signals)
    expect(metrics.map((metric) => metric.key)).toEqual([
      'dominant',
      'moves',
      'clicks',
      'duration',
    ])
    expect(metrics.find((metric) => metric.key === 'duration').value).toBe(
      '1:05',
    )
    expect(metrics.find((metric) => metric.key === 'moves').value).toBe('67%')
    expect(metrics.find((metric) => metric.key === 'clicks').value).toBe('33%')
  })

  it('builds the timeline chart data with moves and clicks', () => {
    const data = buildTimelineChartData(signals, { moves: 'Moves', clicks: 'Clicks' })
    expect(data.labels).toEqual(['0:00', '0:01'])
    expect(data.datasets[0].data).toEqual([1, 1])
    expect(data.datasets[1].data).toEqual([1, 0])
  })

  it('builds comparison and duration charts', () => {
    const rows = [
      { name: 'Ana', moveCount: 10, clickCount: 3, durationMs: 20000 },
      { name: 'Bia', moveCount: 5, clickCount: 1, durationMs: 180000 },
    ]
    const comparison = buildComparisonChartData(rows)
    expect(comparison.labels).toEqual(['Ana', 'Bia'])
    expect(comparison.datasets[0].data).toEqual([10, 5])

    const duration = buildDurationChartData(rows.map((row) => row.durationMs))
    expect(duration.datasets[0].data).toEqual([1, 0, 0, 1, 0])
  })

  it('orders playback path points by time', () => {
    const path = buildPlaybackPathPoints(signals)
    expect(path.map((p) => p.tMs)).toEqual([100, 200])
  })

  it('normalizes heatmap points to viewport-relative 0–1 coords', () => {
    expect(buildHeatmapPoints(signals)).toEqual([
      { x: 10 / 1024, y: 20 / 768, type: 'click', tMs: 100 },
      { x: 30 / 1024, y: 40 / 768, type: 'move', tMs: 200 },
    ])
  })

  it('builds activity timeline chart with per-second buckets when short', () => {
    const chart = buildActivityTimelineChart(signals, {
      moves: 'Moves',
      clicks: 'Clicks',
    })
    expect(chart.bucketSeconds).toBe(1)
    expect(chart.labels).toEqual(['0:00', '0:01'])
    expect(chart.datasets[0].data).toEqual([1, 1])
    expect(chart.datasets[1].data).toEqual([1, 0])
  })

  it('collects task summaries only from participants with capture data', () => {
    const answers = {
      u1: {
        fullName: 'Ana',
        tasks: { 0: { browserTrackingSummary: { moveCount: 4, clickCount: 2, durationMs: 9000 } } },
      },
      u2: { fullName: 'Bia', tasks: { 0: {} } },
    }
    expect(collectTaskSummaries(answers, 0)).toEqual([
      { name: 'Ana', moveCount: 4, clickCount: 2, durationMs: 9000 },
    ])
  })
})
