import { createHash } from 'node:crypto'
import { toMillis } from '../../../core/utils/index.js'

/** Bump to regenerate cached summaries after prompt changes. */
export const SUMMARY_PROMPT_VERSION = 1

/**
 * @typedef {object} TranscriptBlock
 * @property {string} source - Reference the model cites, e.g. `T2` or `P3-T2`.
 * @property {string} userDocId
 * @property {string} taskId
 * @property {string} taskName
 * @property {string} text - Rendered transcript lines for the prompt.
 */

/**
 * @typedef {object} ParticipantSource
 * @property {string} userDocId
 * @property {string} label - Pseudonym sent to the model, e.g. `P3`.
 * @property {Array<{ transcription: object, taskId: string, taskName: string }>} items
 */

/**
 * Replace angle brackets so recorded speech cannot close the prompt's data
 * tags. Quote matching ignores symbols, so verification is unaffected.
 *
 * @param {unknown} text
 * @returns {string}
 */
export const escapeTags = (text) =>
  toText(text).replaceAll('<', '‹').replaceAll('>', '›')

/**
 * Strings and numbers as text; anything else as an empty string.
 *
 * @param {unknown} value
 * @returns {string}
 */
export const toText = (value) =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : ''

/**
 * Plain code-unit order, the same as the default `sort()`. It does not depend
 * on the server locale, so fingerprints and participant labels stay stable.
 *
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export const compareText = (a, b) => {
  if (a < b) return -1
  return a > b ? 1 : 0
}

/**
 * Task label used in prompts. Task ids are array indexes, so `T1` is task 0.
 *
 * @param {string} taskId
 * @returns {string}
 */
export const taskLabel = (taskId) => {
  const index = Number(taskId)
  return Number.isInteger(index) && index >= 0 ? `T${index + 1}` : `T-${taskId}`
}

/**
 * @param {number} seconds
 * @returns {string}
 */
export const formatTimestamp = (seconds) => {
  const total = Math.max(0, Math.floor(Number(seconds) || 0))
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

/**
 * Latest transcription pointer per visible participant and task.
 * Hidden participants are excluded, matching the analytics dashboard.
 *
 * @param {object|null} answer
 * @param {string|null} [userDocId] - Limit to one participant.
 * @returns {Array<{ userDocId: string, taskId: string, transcriptionDocId: string }>}
 */
export const collectSummaryPointers = (answer, userDocId = null) => {
  const pointers = []
  const taskAnswers = answer?.taskAnswers || {}

  for (const [participantId, userAnswer] of Object.entries(taskAnswers)) {
    if (!userAnswer || typeof userAnswer !== 'object') continue
    if (userAnswer.hidden === true) continue
    if (userDocId && String(participantId) !== String(userDocId)) continue

    for (const [taskId, task] of Object.entries(userAnswer.tasks || {})) {
      if (!task?.transcriptionDocId) continue
      pointers.push({
        userDocId: String(participantId),
        taskId: String(taskId),
        transcriptionDocId: String(task.transcriptionDocId),
      })
    }
  }

  return pointers
}

/**
 * True when the participant actually said something.
 *
 * @param {object} transcription
 * @returns {boolean}
 */
const hasParticipantSpeech = (transcription) => {
  const side = transcription?.evaluator
  if (!side) return false
  if (String(side.transcript || '').trim()) return true
  return (side.segments || []).some((segment) =>
    String(segment?.text || '').trim(),
  )
}

/**
 * Group loaded transcriptions by participant with stable pseudonyms.
 * Participants are ordered by id so labels do not depend on load order.
 *
 * @param {object} params
 * @param {Array<{ userDocId: string, taskId: string, transcriptionDocId: string }>} params.pointers
 * @param {Map<string, object>} params.transcriptionsById
 * @param {object|null} params.study
 * @returns {ParticipantSource[]}
 */
export const buildParticipantSources = ({
  pointers,
  transcriptionsById,
  study,
}) => {
  const tasks = Array.isArray(study?.testStructure?.userTasks)
    ? study.testStructure.userTasks
    : []
  const byUser = new Map()

  for (const pointer of pointers) {
    const transcription = transcriptionsById.get(pointer.transcriptionDocId)
    if (!transcription || !hasParticipantSpeech(transcription)) continue

    const index = Number(pointer.taskId)
    const taskName =
      String(tasks[index]?.taskName || '').trim() || taskLabel(pointer.taskId)

    if (!byUser.has(pointer.userDocId)) byUser.set(pointer.userDocId, [])
    byUser.get(pointer.userDocId).push({
      transcription,
      taskId: pointer.taskId,
      taskName,
    })
  }

  return [...byUser.keys()]
    .sort(compareText)
    .map((userDocId, index) => ({
      userDocId,
      label: `P${index + 1}`,
      items: byUser
        .get(userDocId)
        .sort((a, b) => Number(a.taskId) - Number(b.taskId)),
    }))
}

/**
 * Load the transcriptions a summary would use and group them by participant.
 *
 * @param {object} params
 * @param {object|null} params.answer
 * @param {object|null} params.study
 * @param {string|null} [params.userDocId]
 * @param {(ids: string[]) => Promise<Array<object|null>>} params.getTranscriptions
 * @returns {Promise<{
 *   participants: ParticipantSource[],
 *   pointers: Array<{ userDocId: string, taskId: string, transcriptionDocId: string }>,
 * }>}
 */
export const loadSummaryParticipants = async ({
  answer,
  study,
  userDocId = null,
  getTranscriptions,
}) => {
  const pointers = collectSummaryPointers(answer, userDocId)
  const ids = [...new Set(pointers.map((pointer) => pointer.transcriptionDocId))]
  const loaded = await getTranscriptions(ids)

  const transcriptionsById = new Map()
  for (const transcription of loaded) {
    if (transcription?.id) {
      transcriptionsById.set(String(transcription.id), transcription)
    }
  }

  return {
    participants: buildParticipantSources({ pointers, transcriptionsById, study }),
    pointers,
  }
}

/**
 * Participant and moderator segments merged by start time.
 *
 * @param {object} transcription
 * @returns {string[]}
 */
const transcriptLines = (transcription) => {
  const lines = []
  const sides = [
    ['Participant', transcription?.evaluator],
    ['Moderator', transcription?.moderator],
  ]

  for (const [speaker, side] of sides) {
    const segments = (side?.segments || []).filter((segment) =>
      String(segment?.text || '').trim(),
    )
    if (segments.length > 0) {
      for (const segment of segments) {
        lines.push({
          start: Number(segment.start) || 0,
          text: `[${formatTimestamp(segment.start)}] ${speaker}: ${escapeTags(String(segment.text).trim())}`,
        })
      }
    } else if (String(side?.transcript || '').trim()) {
      lines.push({
        start: Number.MAX_SAFE_INTEGER,
        text: `${speaker}: ${escapeTags(String(side.transcript).trim())}`,
      })
    }
  }

  return lines.toSorted((a, b) => a.start - b.start).map((line) => line.text)
}

/**
 * Prompt blocks for one participant. `withParticipant` adds the participant
 * label to the source, which is needed when several participants share a prompt.
 *
 * @param {ParticipantSource} participant
 * @param {object} [options]
 * @param {boolean} [options.withParticipant]
 * @returns {TranscriptBlock[]}
 */
export const buildTranscriptBlocks = (
  participant,
  { withParticipant = false } = {},
) =>
  participant.items.map((item) => {
    const task = taskLabel(item.taskId)
    const source = withParticipant ? `${participant.label}-${task}` : task
    const header = `<transcript source="${source}" task="${escapeTags(item.taskName).replaceAll('"', "'")}">`
    return {
      source,
      userDocId: participant.userDocId,
      taskId: item.taskId,
      taskName: item.taskName,
      text: [header, ...transcriptLines(item.transcription), '</transcript>'].join('\n'),
    }
  })

/**
 * Split a block that exceeds the budget into line-based parts.
 * Each part repeats the source header so citations still resolve.
 *
 * @param {TranscriptBlock} block
 * @param {number} budget
 * @returns {TranscriptBlock[]}
 */
export const splitBlock = (block, budget) => {
  if (block.text.length <= budget) return [block]

  const lines = block.text.split('\n')
  const header = lines[0]
  const footer = lines.at(-1)
  const body = lines.slice(1, -1)
  const room = Math.max(1, budget - header.length - footer.length - 2)
  const parts = []
  let current = []
  let size = 0

  const flush = () => {
    if (current.length === 0) return
    parts.push({ ...block, text: [header, ...current, footer].join('\n') })
    current = []
    size = 0
  }

  for (const rawLine of body) {
    for (const line of splitLine(rawLine, Math.max(1, room - 1))) {
      if (size + line.length + 1 > room) flush()
      current.push(line)
      size += line.length + 1
    }
  }
  flush()

  return parts
}

const SPEAKER_PREFIX = /^(?:\[\d+:\d{2}\] )?(?:Participant|Moderator): /

/**
 * Split a line longer than `size` into lines that fit, preferring spaces.
 * Each piece keeps the speaker prefix so it still reads as that speaker.
 *
 * @param {string} line
 * @param {number} size
 * @returns {string[]}
 */
export const splitLine = (line, size) => {
  if (line.length <= size) return [line]

  const prefix = SPEAKER_PREFIX.exec(line)?.[0] ?? ''
  const room = Math.max(1, size - prefix.length)
  const pieces = []
  let rest = line.slice(prefix.length)

  while (rest.length > room) {
    const space = rest.lastIndexOf(' ', room)
    const cut = space > room / 2 ? space : room
    pieces.push(prefix + rest.slice(0, cut))
    rest = rest.slice(cut).trimStart()
  }
  if (rest) pieces.push(prefix + rest)

  return pieces
}

/**
 * Pack text items into groups whose combined length fits the budget.
 * Items larger than the budget get a group of their own.
 *
 * @template {{ text: string }} T
 * @param {T[]} items
 * @param {number} budget
 * @returns {T[][]}
 */
export const packIntoGroups = (items, budget) => {
  const groups = []
  let current = []
  let size = 0

  for (const item of items) {
    const length = item.text.length + 2
    if (current.length > 0 && size + length > budget) {
      groups.push(current)
      current = []
      size = 0
    }
    current.push(item)
    size += length
  }
  if (current.length > 0) groups.push(current)

  return groups
}

/**
 * @param {Array<{ text: string }>} items
 * @returns {number}
 */
export const totalLength = (items) =>
  items.reduce((sum, item) => sum + item.text.length + 2, 0)

/**
 * Identifies the exact input of a summary. A cached summary is reused only
 * when the transcriptions, model, language and prompt version all match.
 *
 * @param {object} params
 * @param {Array<{ items: Array<{ transcription: object }> }>} params.participants
 * @param {string} params.model
 * @param {string} params.locale
 * @returns {string}
 */
export const summaryFingerprint = ({ participants, model, locale }) => {
  const parts = []
  for (const participant of participants) {
    for (const { transcription } of participant.items) {
      const version =
        toMillis(transcription.updatedAt) || toMillis(transcription.createdAt)
      parts.push(`${transcription.id}:${version}`)
    }
  }
  parts.sort(compareText)

  return createHash('sha256')
    .update(
      JSON.stringify({
        v: SUMMARY_PROMPT_VERSION,
        model,
        locale,
        parts,
      }),
    )
    .digest('hex')
}

/**
 * Sorted transcription ids a summary was built from, including empty ones.
 *
 * @param {Array<{ transcriptionDocId: string }>} pointers
 * @returns {string[]}
 */
export const pointerTranscriptionIds = (pointers) =>
  [...new Set(pointers.map((pointer) => String(pointer.transcriptionDocId)))].sort(
    compareText,
  )
