import OpenAI from 'openai'
import { fail } from '../../../core/errors.js'
import { SUMMARY_RESPONSE_SCHEMA } from './transcriptSummaryPrompt.js'

export const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1'
const DEFAULT_MODEL = 'openai/gpt-4.1-mini'
const REQUEST_TIMEOUT_MS = 120_000
const MAX_OUTPUT_TOKENS = 2500

/**
 * Summary model settings from the environment. The summary can use its own
 * key and model, and falls back to the heuristic agents' OpenRouter settings.
 *
 * @param {NodeJS.ProcessEnv} env
 * @returns {{ apiKey: string|null, model: string, baseURL: string, siteUrl: string|null }}
 */
export const readSummaryModelConfig = (env) => ({
  apiKey:
    env.TRANSCRIPTION_SUMMARY_OPENROUTER_API_KEY ||
    env.AGENTS_RESPONSE_OPENROUTER_API_KEY ||
    env.OPENROUTER_API_KEY ||
    null,
  model:
    env.TRANSCRIPTION_SUMMARY_OPENROUTER_MODEL ||
    env.OPENROUTER_MODEL ||
    DEFAULT_MODEL,
  baseURL: OPENROUTER_BASE_URL,
  siteUrl: env.SITE_URL || null,
})

/**
 * @param {string} content
 * @returns {object|null}
 */
export const parseJsonContent = (content) => {
  let text = String(content || '').trim()
  if (text.startsWith('```')) {
    text = text.replace(/^```[a-zA-Z]*\s*/, '').replace(/```\s*$/, '').trim()
  }
  try {
    const parsed = JSON.parse(text)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed
      : null
  } catch {
    return null
  }
}

/**
 * Provider errors that a retry cannot fix.
 *
 * @param {unknown} err
 * @returns {boolean}
 */
const isPermanentProviderError = (err) =>
  [400, 401, 402, 403, 404].includes(Number(err?.status))

/**
 * Chat client that returns the parsed structured summary JSON.
 *
 * @param {ReturnType<typeof readSummaryModelConfig>} config
 * @param {object} [options]
 * @param {typeof OpenAI} [options.OpenAIClass] - Injected in tests.
 * @returns {{ model: string, complete: (messages: object[]) => Promise<object> }}
 */
export const createOpenRouterSummaryClient = (
  config,
  { OpenAIClass = OpenAI } = {},
) => {
  if (!config?.apiKey) {
    fail('failed-precondition', 'The transcription summary model is not configured')
  }

  const client = new OpenAIClass({
    apiKey: config.apiKey,
    baseURL: config.baseURL,
    timeout: REQUEST_TIMEOUT_MS,
    maxRetries: 2,
    defaultHeaders: {
      'X-OpenRouter-Title': 'RUXAILAB',
      ...(config.siteUrl ? { 'HTTP-Referer': config.siteUrl } : {}),
    },
  })

  return {
    model: config.model,
    async complete(messages) {
      let completion
      try {
        completion = await client.chat.completions.create({
          model: config.model,
          temperature: 0.2,
          max_tokens: MAX_OUTPUT_TOKENS,
          response_format: {
            type: 'json_schema',
            json_schema: SUMMARY_RESPONSE_SCHEMA,
          },
          messages,
        })
      } catch (err) {
        console.error('Transcription summary request failed', {
          model: config.model,
          status: err?.status ?? null,
        })
        if (isPermanentProviderError(err)) {
          fail('failed-precondition', 'The summary model rejected the request')
        }
        throw new Error('The summary model is unavailable')
      }

      const choice = completion?.choices?.[0]
      const parsed = parseJsonContent(choice?.message?.content)
      if (!parsed) {
        console.error('Transcription summary returned invalid JSON', {
          model: config.model,
          finishReason: choice?.finish_reason ?? null,
        })
        throw new Error('The summary model returned an invalid response')
      }
      return parsed
    },
  }
}
