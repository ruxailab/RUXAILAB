import { buildTaskAggregates } from './buildTaskAggregates.js'

/**
 * Map POST /process_task JSON into a Firestore document body.
 * Does not read JSONL or report.json from disk.
 *
 * @param {object} payload
 * @returns {object}
 */
export function mapProcessTaskResult(payload = {}) {
  const counts = asObject(payload.counts)
  const report = sanitizeReport(payload.report, counts)
  const fusedTimeline = asList(payload.fused_timeline)
  const features = {
    webcam: asList(payload.features?.webcam),
    audio: asList(payload.features?.audio),
    screen: asList(payload.features?.screen),
    mouse: asList(payload.features?.mouse),
  }
  const modalitiesPresent = mapModalities(payload.modalities_present)
  const durationSeconds = toNullableNumber(
    payload.duration_seconds ?? report.duration_seconds,
  )

  return {
    studyId: asString(payload.study_id),
    durationSeconds: durationSeconds ?? 0,
    modalitiesPresent,
    counts,
    report,
    fusedTimeline,
    features,
    aggregates: buildTaskAggregates({ fusedTimeline, features }),
  }
}

/**
 * @param {object|null|undefined} report
 * @param {object} counts
 * @returns {object}
 */
export function sanitizeReport(report, counts = {}) {
  if (!isPlainObject(report)) {
    return {
      architecture: null,
      description: null,
      inputs: emptyInputs(),
      duration_seconds: null,
      counts,
      notes: [],
      config: {},
    }
  }

  const config = sanitizeConfig(report.config)
  const inputs = sanitizeInputs(report.inputs)

  return {
    architecture: report.architecture ?? null,
    description: report.description ?? null,
    inputs,
    duration_seconds: toNullableNumber(report.duration_seconds),
    counts,
    notes: asList(report.notes).filter((note) => typeof note === 'string'),
    config,
  }
}

function sanitizeConfig(config) {
  if (!isPlainObject(config)) return {}
  const cleaned = cloneJson(config)
  delete cleaned.output_dir
  return cleaned
}

function sanitizeInputs(inputs) {
  const empty = emptyInputs()
  if (!isPlainObject(inputs)) return empty
  return {
    webcam_video: basenameOrNull(inputs.webcam_video ?? inputs.webcam),
    audio_source: basenameOrNull(inputs.audio_source ?? inputs.audio),
    screen_video: basenameOrNull(inputs.screen_video ?? inputs.screen),
    mouse_tracking: basenameOrNull(inputs.mouse_tracking ?? inputs.mouse),
  }
}

function emptyInputs() {
  return {
    webcam_video: null,
    audio_source: null,
    screen_video: null,
    mouse_tracking: null,
  }
}

function mapModalities(value) {
  const source = isPlainObject(value) ? value : {}
  return {
    webcam: Boolean(source.webcam),
    audio: Boolean(source.audio),
    screen: Boolean(source.screen),
    mouseTracking: Boolean(source.mouse_tracking ?? source.mouse),
  }
}

function asList(value) {
  if (!Array.isArray(value)) return []
  return value
    .filter((item) => item != null)
    .map((item) => (isPlainObject(item) ? cloneJson(item) : item))
}

function asObject(value) {
  return isPlainObject(value) ? cloneJson(value) : {}
}

function asString(value) {
  if (value == null) return null
  const text = String(value).trim()
  return text || null
}

function basenameOrNull(value) {
  if (value == null) return null
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (!text) return null
  const parts = text.split(/[\\/]/)
  return parts[parts.length - 1] || null
}

function toNullableNumber(value) {
  if (value == null || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value))
}
