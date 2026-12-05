import { fail } from '../../../core/errors.js'
import { TranscriptionSummary } from '../models/TranscriptionSummary.js'
import { resolveSummaryContext } from './resolveSummaryContext.js'
import {
  SUMMARY_PROMPT_VERSION,
  buildParticipantSources,
  buildTranscriptBlocks,
  collectSummaryPointers,
  packIntoGroups,
  splitBlock,
  pointerTranscriptionIds,
  summaryFingerprint,
  taskLabel,
  totalLength,
} from './transcriptSummaryInput.js'
import {
  buildCombineMessages,
  buildTranscriptMessages,
  renderSummaryBlock,
  resolveSummaryLocale,
} from './transcriptSummaryPrompt.js'
import {
  buildSearchIndex,
  verifySummaryEvidence,
} from './verifySummaryEvidence.js'

export const DEFAULT_DIRECT_CHAR_BUDGET = 48_000
export const DEFAULT_SUMMARY_CONCURRENCY = 4
const MIN_CHAR_BUDGET = 4_000
const MAX_COMBINE_DEPTH = 8

/**
 * Run `fn` over `items` with at most `limit` calls in flight, keeping order.
 *
 * @template T, R
 * @param {T[]} items
 * @param {number} limit
 * @param {(item: T, index: number) => Promise<R>} fn
 * @returns {Promise<R[]>}
 */
export async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length)
  let next = 0

  const worker = async () => {
    while (next < items.length) {
      const index = next
      next += 1
      results[index] = await fn(items[index], index)
    }
  }

  const workers = Array.from(
    { length: Math.max(1, Math.min(limit, items.length)) },
    worker,
  )
  await Promise.all(workers)
  return results
}

/**
 * Generates an AI summary of a study's transcriptions, in one request when
 * they fit the budget and per participant then combined when they do not.
 */
export class GenerateTranscriptionSummaryService {
  /**
   * @param {object} deps
   * @param {{ get: Function }} deps.answerRepository
   * @param {{ isSuperAdmin: Function }} deps.userRepository
   * @param {{ get: Function, findByAnswersDocId: Function }} deps.studyRepository
   * @param {{ get: Function }} deps.transcriptionRepository
   * @param {{ get: Function, save: Function }} deps.summaryRepository
   * @param {{ model: string, complete: (messages: object[]) => Promise<object> }} deps.modelClient
   * @param {{ serverTimestamp: Function }} deps.FieldValue
   * @param {number} [deps.directCharBudget]
   * @param {number} [deps.concurrency]
   */
  constructor({
    answerRepository,
    userRepository,
    studyRepository,
    transcriptionRepository,
    summaryRepository,
    modelClient,
    FieldValue,
    directCharBudget = DEFAULT_DIRECT_CHAR_BUDGET,
    concurrency = DEFAULT_SUMMARY_CONCURRENCY,
  }) {
    this.answerRepository = answerRepository
    this.userRepository = userRepository
    this.studyRepository = studyRepository
    this.transcriptionRepository = transcriptionRepository
    this.summaryRepository = summaryRepository
    this.modelClient = modelClient
    this.FieldValue = FieldValue
    this.budget = Math.max(
      MIN_CHAR_BUDGET,
      Number(directCharBudget) || DEFAULT_DIRECT_CHAR_BUDGET,
    )
    this.concurrency = Math.max(
      1,
      Math.floor(Number(concurrency) || DEFAULT_SUMMARY_CONCURRENCY),
    )
  }

  /**
   * @param {object} params
   * @param {string} params.uid
   * @param {object} params.input
   * @param {string} params.input.answersDocId
   * @param {string|null} [params.input.studyId]
   * @param {string|null} [params.input.userDocId] - Summarise one participant only.
   * @param {string} [params.input.locale]
   * @returns {Promise<{
   *   scope: 'study'|'participant',
   *   userDocId: string|null,
   *   strategy: string,
   *   participantCount: number,
   * }>}
   */
  async execute({ uid, input }) {
    const { answersDocId, studyId = null, userDocId = null } = input || {}
    const locale = resolveSummaryLocale(input?.locale)

    const { answer, study } = await resolveSummaryContext(
      {
        answerRepository: this.answerRepository,
        userRepository: this.userRepository,
        studyRepository: this.studyRepository,
      },
      { uid, answersDocId, studyId, userDocId },
    )

    const { participants, pointers } = await this.loadParticipants({
      answer,
      study,
      userDocId,
    })
    if (participants.length === 0) {
      fail('failed-precondition', 'There are no transcriptions to summarise')
    }

    const indexes = new Map()
    for (const participant of participants) {
      for (const { transcription, taskId } of participant.items) {
        indexes.set(
          `${participant.userDocId}:${taskId}`,
          buildSearchIndex(transcription),
        )
      }
    }

    const context = {
      answersDocId,
      study,
      studyTitle: String(study.testTitle || 'Untitled study').slice(0, 200),
      locale,
      indexes,
      pointers,
    }

    const result = userDocId
      ? await this.summarizeParticipant(participants[0], context)
      : await this.summarizeStudy(participants, context)

    const summary = this.toModel({
      participants,
      userDocId,
      locale,
      transcriptionIds: pointerTranscriptionIds(pointers),
      ...result,
    })
    await this.saveIfCurrent(summary, context)

    if (result.droppedEvidence > 0) {
      console.warn('Transcription summary dropped unverified quotes', {
        answersDocId,
        scope: summary.scope,
        droppedEvidence: result.droppedEvidence,
      })
    }

    return {
      scope: summary.scope,
      userDocId: summary.userDocId,
      strategy: summary.strategy,
      participantCount: summary.participantCount,
    }
  }

  /**
   * @param {object} params
   * @param {object} params.answer
   * @param {object} params.study
   * @param {string|null} params.userDocId
   * @returns {Promise<{
   *   participants: import('./transcriptSummaryInput.js').ParticipantSource[],
   *   pointers: Array<{ userDocId: string, taskId: string, transcriptionDocId: string }>,
   * }>}
   */
  async loadParticipants({ answer, study, userDocId }) {
    const pointers = collectSummaryPointers(answer, userDocId)
    const ids = [...new Set(pointers.map((p) => p.transcriptionDocId))]
    const loaded = await Promise.all(
      ids.map((id) => this.transcriptionRepository.get(id)),
    )

    const transcriptionsById = new Map()
    for (const transcription of loaded) {
      if (transcription?.id) {
        transcriptionsById.set(String(transcription.id), transcription)
      }
    }

    return {
      participants: buildParticipantSources({
        pointers,
        transcriptionsById,
        study,
      }),
      pointers,
    }
  }

  /**
   * @param {object} params
   * @param {import('./transcriptSummaryInput.js').ParticipantSource[]} params.participants
   * @param {string|null} params.userDocId
   * @param {string} params.locale
   * @param {string[]} params.transcriptionIds
   * @param {{ overview: string, findings: object[], limitations: string }} params.summary
   * @param {string} params.strategy
   * @param {number} params.droppedEvidence
   * @returns {TranscriptionSummary}
   */
  toModel({
    participants,
    userDocId,
    locale,
    transcriptionIds,
    summary,
    strategy,
    droppedEvidence,
  }) {
    return new TranscriptionSummary({
      scope: userDocId ? 'participant' : 'study',
      userDocId: userDocId || null,
      ...summary,
      strategy,
      model: this.modelClient.model,
      locale,
      promptVersion: SUMMARY_PROMPT_VERSION,
      fingerprint: summaryFingerprint({
        participants,
        model: this.modelClient.model,
        locale,
      }),
      transcriptionIds,
      participantCount: participants.length,
      droppedEvidence,
      generatedAt: this.FieldValue.serverTimestamp(),
    })
  }

  /**
   * Summarise one participant, in chunks when their transcripts exceed the budget.
   *
   * @param {import('./transcriptSummaryInput.js').ParticipantSource} participant
   * @param {object} context
   * @returns {Promise<{ summary: object, strategy: string, droppedEvidence: number }>}
   */
  async summarizeParticipant(participant, context) {
    const resolveSource = (source) => {
      const match = /^T(\d+)$/i.exec(source.replace(/\s+/g, ''))
      if (!match) return null
      const taskId = String(Number(match[1]) - 1)
      const index = context.indexes.get(`${participant.userDocId}:${taskId}`)
      return index ? { userDocId: participant.userDocId, taskId, index } : null
    }
    const sourceFor = (evidence) => taskLabel(evidence.taskId)
    const scopeDescription = `one participant, ${participant.items.length} task recording(s)`

    const parts = buildTranscriptBlocks(participant).flatMap((block) =>
      splitBlock(block, this.budget),
    )
    const groups = packIntoGroups(parts, this.budget)

    if (groups.length === 1) {
      const verified = await this.summarizeTranscripts({
        blocks: groups[0],
        partial: false,
        scopeDescription,
        resolveSource,
        context,
      })
      return { ...verified, strategy: 'direct' }
    }

    const partials = await mapWithConcurrency(
      groups,
      this.concurrency,
      async (group, index) => ({
        label: `part ${index + 1}`,
        summary: (
          await this.summarizeTranscripts({
            blocks: group,
            partial: true,
            scopeDescription,
            resolveSource,
            context,
          })
        ).summary,
      }),
    )

    const combined = await this.combine({
      items: partials,
      scopeDescription,
      resolveSource,
      sourceFor,
      context,
    })
    return { ...combined, strategy: 'chunked' }
  }

  /**
   * Summarise the whole study.
   *
   * @param {import('./transcriptSummaryInput.js').ParticipantSource[]} participants
   * @param {object} context
   * @returns {Promise<{ summary: object, strategy: string, droppedEvidence: number }>}
   */
  async summarizeStudy(participants, context) {
    const byLabel = new Map(participants.map((p) => [p.label, p]))
    const labelByUser = new Map(participants.map((p) => [p.userDocId, p.label]))

    const resolveSource = (source) => {
      const match = /^(P\d+)\W*T(\d+)$/i.exec(source.replace(/\s+/g, ''))
      if (!match) return null
      const participant = byLabel.get(match[1].toUpperCase())
      if (!participant) return null
      const taskId = String(Number(match[2]) - 1)
      const index = context.indexes.get(`${participant.userDocId}:${taskId}`)
      return index ? { userDocId: participant.userDocId, taskId, index } : null
    }
    const sourceFor = (evidence) =>
      `${labelByUser.get(evidence.userDocId) || 'P?'}-${taskLabel(evidence.taskId)}`
    const scopeDescription = `${participants.length} participant(s), all task recordings`

    const blocks = participants.flatMap((participant) =>
      buildTranscriptBlocks(participant, { withParticipant: true }),
    )

    if (totalLength(blocks) <= this.budget) {
      const verified = await this.summarizeTranscripts({
        blocks,
        partial: false,
        scopeDescription,
        resolveSource,
        context,
      })
      return { ...verified, strategy: 'direct' }
    }

    const items = await mapWithConcurrency(
      participants,
      this.concurrency,
      async (participant) => ({
        label: participant.label,
        summary: await this.participantDigest(participant, context),
      }),
    )

    const combined = await this.combine({
      items,
      scopeDescription,
      resolveSource,
      sourceFor,
      context,
    })
    return { ...combined, strategy: 'map-reduce' }
  }

  /**
   * Participant summary for the map step, reused when its fingerprint matches.
   *
   * @param {import('./transcriptSummaryInput.js').ParticipantSource} participant
   * @param {object} context
   * @returns {Promise<{ overview: string, findings: object[], limitations: string }>}
   */
  async participantDigest(participant, context) {
    const fingerprint = summaryFingerprint({
      participants: [participant],
      model: this.modelClient.model,
      locale: context.locale,
    })
    const cached = await this.summaryRepository.get(participant.userDocId)
    if (cached?.fingerprint === fingerprint) {
      return {
        overview: cached.overview,
        findings: cached.findings,
        limitations: cached.limitations,
      }
    }

    const result = await this.summarizeParticipant(participant, context)
    await this.saveIfCurrent(
      this.toModel({
        participants: [participant],
        userDocId: participant.userDocId,
        locale: context.locale,
        transcriptionIds: pointerTranscriptionIds(
          context.pointers.filter(
            (pointer) => pointer.userDocId === participant.userDocId,
          ),
        ),
        ...result,
      }),
      context,
    )
    return result.summary
  }

  /**
   * Save a summary only if its transcriptions did not change while it was
   * generated. A deleted or re-run transcription would otherwise come back
   * in a summary saved after the change. The error is retried, so the next
   * attempt summarises the current transcriptions.
   *
   * @param {TranscriptionSummary} summary
   * @param {{ answersDocId: string, study: object }} context
   * @returns {Promise<void>}
   */
  async saveIfCurrent(summary, { answersDocId, study }) {
    const answer = await this.answerRepository.get(answersDocId)
    const { participants, pointers } = await this.loadParticipants({
      answer,
      study,
      userDocId: summary.userDocId,
    })
    const fingerprint = summaryFingerprint({
      participants,
      model: summary.model,
      locale: summary.locale,
    })
    const ids = pointerTranscriptionIds(pointers)
    const unchanged =
      fingerprint === summary.fingerprint &&
      ids.length === summary.transcriptionIds.length &&
      ids.every((id, index) => id === summary.transcriptionIds[index])

    if (!unchanged) {
      throw new Error('The transcriptions changed while the summary was generated')
    }
    await this.summaryRepository.save(summary)
  }

  /**
   * @param {object} params
   * @param {Array<{ text: string }>} params.blocks
   * @param {boolean} params.partial
   * @param {string} params.scopeDescription
   * @param {Function} params.resolveSource
   * @param {object} params.context
   * @returns {Promise<{ summary: object, droppedEvidence: number }>}
   */
  async summarizeTranscripts({
    blocks,
    partial,
    scopeDescription,
    resolveSource,
    context,
  }) {
    const raw = await this.modelClient.complete(
      buildTranscriptMessages({
        studyTitle: context.studyTitle,
        scopeDescription,
        locale: context.locale,
        blocks: blocks.map((block) => block.text),
        partial,
      }),
    )
    return verifySummaryEvidence({ raw, resolveSource })
  }

  /**
   * Combine summaries, in batches when they do not fit in one request.
   *
   * @param {object} params
   * @param {Array<{ label: string, summary: object }>} params.items
   * @param {string} params.scopeDescription
   * @param {Function} params.resolveSource
   * @param {(evidence: object) => string} params.sourceFor
   * @param {object} params.context
   * @param {number} [params.depth]
   * @returns {Promise<{ summary: object, droppedEvidence: number }>}
   */
  async combine({
    items,
    scopeDescription,
    resolveSource,
    sourceFor,
    context,
    depth = 0,
  }) {
    if (depth >= MAX_COMBINE_DEPTH) {
      fail('failed-precondition', 'The study is too large to summarise')
    }

    const rendered = items.map((item) => ({
      text: renderSummaryBlock({
        label: item.label,
        summary: item.summary,
        sourceFor,
      }),
    }))
    let groups = packIntoGroups(rendered, this.budget)
    // Pair oversized summaries so each round still halves the count.
    if (groups.length > 1 && groups.length === rendered.length) {
      groups = []
      for (let i = 0; i < rendered.length; i += 2) {
        groups.push(rendered.slice(i, i + 2))
      }
    }

    const request = async (group, partial) => {
      const raw = await this.modelClient.complete(
        buildCombineMessages({
          studyTitle: context.studyTitle,
          scopeDescription,
          locale: context.locale,
          blocks: group.map((block) => block.text),
          partial,
        }),
      )
      return verifySummaryEvidence({ raw, resolveSource })
    }

    if (groups.length === 1) return request(groups[0], false)

    const next = await mapWithConcurrency(
      groups,
      this.concurrency,
      async (group, index) => ({
        label: `group ${index + 1}`,
        summary: (await request(group, true)).summary,
      }),
    )

    return this.combine({
      items: next,
      scopeDescription,
      resolveSource,
      sourceFor,
      context,
      depth: depth + 1,
    })
  }
}
