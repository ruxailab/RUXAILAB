/**
 * Task-level rollups from fused_timeline and features.mouse.
 * The Architecture B API does not send this summary.
 *
 * @param {object} params
 * @param {object[]} [params.fusedTimeline]
 * @param {{ webcam?: object[], audio?: object[], mouse?: object[] }} [params.features]
 * @returns {object}
 */
export function buildTaskAggregates({ fusedTimeline = [], features = {} } = {}) {
  const windows = Array.isArray(fusedTimeline) ? fusedTimeline : []
  const webcam = Array.isArray(features.webcam) ? features.webcam : []
  const audio = Array.isArray(features.audio) ? features.audio : []
  const mouse = Array.isArray(features.mouse) ? features.mouse : []

  const sentimentDistribution = emptySentimentDistribution()
  const engagementValues = []
  const cognitiveLoadValues = []
  const frustrationValues = []

  for (const window of windows) {
    const signals = isPlainObject(window?.signals) ? window.signals : {}
    bumpDistribution(sentimentDistribution, signals.sentiment)
    pushLabel(engagementValues, signals.engagement)
    pushLabel(cognitiveLoadValues, signals.cognitive_load)
    pushLabel(frustrationValues, signals.frustration_risk)
  }

  return {
    sentimentDistribution,
    valenceMean:
      meanOf(numericField(webcam, 'valence_proxy')) ??
      meanOf(
        windows.flatMap((window) =>
          numericValues(window?.webcam?.valence_proxy_mean),
        ),
      ),
    arousalMean:
      meanOf([
        ...numericField(webcam, 'arousal_proxy'),
        ...numericField(audio, 'arousal_proxy'),
      ]) ??
      meanOf(
        windows.flatMap((window) =>
          numericValues(
            window?.signals?.arousal_proxy_mean ??
              window?.webcam?.arousal_proxy_mean,
          ),
        ),
      ),
    engagementMode: modeOf(engagementValues),
    cognitiveLoadMode: modeOf(cognitiveLoadValues),
    frustrationRiskMode: modeOf(frustrationValues),
    clickCount: sumField(mouse, 'click_count'),
    pausesBeforeClick: sumField(mouse, 'pauses_before_click'),
    windowCount: windows.length,
  }
}

function emptySentimentDistribution() {
  return {
    positive: 0,
    negative: 0,
    neutral: 0,
    unknown: 0,
  }
}

function bumpDistribution(distribution, value) {
  if (value == null) {
    distribution.unknown += 1
    return
  }
  const key = String(value)
  if (Object.prototype.hasOwnProperty.call(distribution, key)) {
    distribution[key] += 1
    return
  }
  distribution.unknown += 1
}

function pushLabel(list, value) {
  if (value == null) return
  const label = String(value)
  if (!label || label === 'unknown') return
  list.push(label)
}

function numericField(items, key) {
  return items.flatMap((item) => numericValues(item?.[key]))
}

function numericValues(value) {
  if (value == null || value === '') return []
  const number = Number(value)
  return Number.isFinite(number) ? [number] : []
}

function meanOf(values) {
  if (!values.length) return null
  const total = values.reduce((sum, value) => sum + value, 0)
  return total / values.length
}

function modeOf(values) {
  if (!values.length) return null
  const counts = new Map()
  for (const value of values) {
    counts.set(value, (counts.get(value) || 0) + 1)
  }
  return [...counts.entries()].sort((left, right) => right[1] - left[1])[0][0]
}

function sumField(items, key) {
  return items.reduce((sum, item) => {
    const number = Number(item?.[key])
    return sum + (Number.isFinite(number) ? number : 0)
  }, 0)
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}
