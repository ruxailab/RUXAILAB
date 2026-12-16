import { mapProcessTaskResult } from '../service/mapProcessTaskResult.js'
import { buildTaskAggregates } from '../service/buildTaskAggregates.js'

const payload = {
  study_id: 'study-1',
  answers_doc_id: 'answer-1',
  user_doc_id: 'evaluator-1',
  task_id: '0',
  duration_seconds: 160.28,
  modalities_present: {
    webcam: true,
    audio: true,
    screen: true,
    mouse_tracking: true,
  },
  counts: {
    webcam_samples: 2,
    audio_segments: 1,
    screen_samples: 0,
    mouse_windows: 1,
    fused_windows: 2,
  },
  report: {
    architecture: 'B',
    description: 'Architecture B',
    report_path: '/tmp/report.json',
    outputs: { fused: '/tmp/fused.jsonl' },
    inputs: {
      webcam_video: '/tmp/assets/webcam/clip.webm',
      audio_source: null,
      screen_video: '',
      mouse_tracking: 'mouse.ndjson',
    },
    duration_seconds: 160.28,
    counts: { fused_windows: 2 },
    notes: ['Sentimento proxy: neutral'],
    config: {
      output_dir: '/tmp/work/output',
      fusion: { window_seconds: 5 },
    },
  },
  fused_timeline: [
    {
      window_start: 0,
      window_end: 5,
      webcam: { available: true, valence_proxy_mean: 0.2 },
      audio: { available: true },
      screen: { available: false },
      mouse: { available: true },
      signals: {
        sentiment: 'positive',
        sentiment_score: 0.2,
        engagement: 'high',
        cognitive_load: 'medium',
        frustration_risk: 'low',
        confidence: 'high',
        arousal_proxy_mean: 0.4,
      },
      notes: ['ok'],
    },
    {
      window_start: 5,
      window_end: 10,
      webcam: { available: false },
      audio: { available: false },
      signals: {
        sentiment: 'neutral',
        sentiment_score: 0,
        engagement: 'medium',
        cognitive_load: 'medium',
        frustration_risk: 'low',
        confidence: 'medium',
      },
      notes: [],
    },
  ],
  features: {
    webcam: [
      { timestamp: 0, valence_proxy: 0.1, arousal_proxy: 0.2, raw: { a: 1 } },
      { timestamp: 1, valence_proxy: 0.3, arousal_proxy: 0.4 },
    ],
    audio: [{ start: 0, end: 2, text: 'hello', arousal_proxy: 0.5 }],
    screen: [],
    mouse: [
      {
        timestamp: 0,
        click_count: 3,
        pauses_before_click: 2,
        move_count: 10,
      },
    ],
  },
}

describe('mapProcessTaskResult', () => {
  it('maps the process_task DTO without disk paths or JSONL reconstruction', () => {
    const mapped = mapProcessTaskResult(payload)

    expect(mapped.studyId).toBe('study-1')
    expect(mapped.durationSeconds).toBe(160.28)
    expect(mapped.modalitiesPresent).toEqual({
      webcam: true,
      audio: true,
      screen: true,
      mouseTracking: true,
    })
    expect(mapped.counts).toEqual(payload.counts)
    expect(mapped.report.counts).toEqual(payload.counts)
    expect(mapped.report.report_path).toBeUndefined()
    expect(mapped.report.outputs).toBeUndefined()
    expect(mapped.report.config.output_dir).toBeUndefined()
    expect(mapped.report.config.fusion).toEqual({ window_seconds: 5 })
    expect(mapped.report.inputs).toEqual({
      webcam_video: 'clip.webm',
      audio_source: null,
      screen_video: null,
      mouse_tracking: 'mouse.ndjson',
    })
    expect(mapped.fusedTimeline).toHaveLength(2)
    expect(mapped.fusedTimeline[0].webcam.valence_proxy_mean).toBe(0.2)
    expect(mapped.fusedTimeline[0].notes).toEqual(['ok'])
    expect(mapped.features.webcam).toHaveLength(2)
    expect(mapped.features.screen).toEqual([])
    expect(mapped.features.mouse[0].click_count).toBe(3)
  })

  it('treats missing features as empty lists', () => {
    const mapped = mapProcessTaskResult({
      study_id: 's',
      fused_timeline: null,
      features: null,
    })
    expect(mapped.fusedTimeline).toEqual([])
    expect(mapped.features).toEqual({
      webcam: [],
      audio: [],
      screen: [],
      mouse: [],
    })
  })
})

describe('buildTaskAggregates', () => {
  it('computes sentiment, mouse clicks and modes from timeline and mouse features', () => {
    const mapped = mapProcessTaskResult(payload)
    expect(mapped.aggregates).toEqual(
      expect.objectContaining({
        sentimentDistribution: {
          positive: 1,
          negative: 0,
          neutral: 1,
          unknown: 0,
        },
        valenceMean: 0.2,
        engagementMode: 'high',
        cognitiveLoadMode: 'medium',
        frustrationRiskMode: 'low',
        clickCount: 3,
        pausesBeforeClick: 2,
        windowCount: 2,
      }),
    )
    expect(mapped.aggregates.arousalMean).toBeCloseTo(0.3666, 2)
  })

  it('skips null numeric values and unknown labels', () => {
    const aggregates = buildTaskAggregates({
      fusedTimeline: [
        {
          signals: {
            sentiment: null,
            engagement: 'unknown',
            cognitive_load: null,
            frustration_risk: 'high',
          },
          webcam: { available: false },
        },
      ],
      features: {
        webcam: [{ valence_proxy: null, arousal_proxy: null }],
        mouse: [{ click_count: null, pauses_before_click: 0 }],
      },
    })

    expect(aggregates.sentimentDistribution.unknown).toBe(1)
    expect(aggregates.valenceMean).toBeNull()
    expect(aggregates.arousalMean).toBeNull()
    expect(aggregates.engagementMode).toBeNull()
    expect(aggregates.frustrationRiskMode).toBe('high')
    expect(aggregates.clickCount).toBe(0)
  })
})
