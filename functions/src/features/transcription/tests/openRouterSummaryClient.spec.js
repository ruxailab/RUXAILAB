import { jest } from '@jest/globals'
import { AppError } from '../../../core/errors.js'
import { isPermanentTaskError } from '../../../core/tasks/isPermanentTaskError.js'
import {
  OPENROUTER_BASE_URL,
  createOpenRouterSummaryClient,
  parseJsonContent,
  readSummaryModelConfig,
} from '../service/openRouterSummaryClient.js'
import { SUMMARY_RESPONSE_SCHEMA } from '../service/transcriptSummaryPrompt.js'

const config = {
  apiKey: 'test-key',
  model: 'test/model',
  baseURL: OPENROUTER_BASE_URL,
  siteUrl: 'https://app.test',
}

const fakeOpenAI = (create) => {
  const instances = []
  class FakeOpenAI {
    constructor(options) {
      this.options = options
      this.chat = { completions: { create } }
      instances.push(this)
    }
  }
  return { FakeOpenAI, instances }
}

const reply = (content, finishReason = 'stop') => ({
  choices: [{ message: { content }, finish_reason: finishReason }],
})

const providerError = (status) =>
  Object.assign(new Error(`HTTP ${status}`), { status })

describe('readSummaryModelConfig', () => {
  it('prefers the summary settings, then the shared OpenRouter settings', () => {
    expect(
      readSummaryModelConfig({
        TRANSCRIPTION_SUMMARY_OPENROUTER_API_KEY: 'summary-key',
        AGENTS_RESPONSE_OPENROUTER_API_KEY: 'agents-key',
        OPENROUTER_API_KEY: 'shared-key',
        TRANSCRIPTION_SUMMARY_OPENROUTER_MODEL: 'summary/model',
        OPENROUTER_MODEL: 'shared/model',
        SITE_URL: 'https://app.test',
      }),
    ).toEqual({
      apiKey: 'summary-key',
      model: 'summary/model',
      baseURL: OPENROUTER_BASE_URL,
      siteUrl: 'https://app.test',
    })

    expect(
      readSummaryModelConfig({
        AGENTS_RESPONSE_OPENROUTER_API_KEY: 'agents-key',
        OPENROUTER_API_KEY: 'shared-key',
        OPENROUTER_MODEL: 'shared/model',
      }),
    ).toMatchObject({ apiKey: 'agents-key', model: 'shared/model', siteUrl: null })

    expect(readSummaryModelConfig({ OPENROUTER_API_KEY: 'shared-key' })).toMatchObject({
      apiKey: 'shared-key',
      model: 'openai/gpt-4.1-mini',
    })
  })

  it('returns no key when none is set', () => {
    expect(readSummaryModelConfig({}).apiKey).toBeNull()
  })
})

describe('parseJsonContent', () => {
  it('parses plain and fenced JSON objects', () => {
    expect(parseJsonContent('{"overview":"a"}')).toEqual({ overview: 'a' })
    expect(parseJsonContent('```json\n{"overview":"a"}\n```')).toEqual({
      overview: 'a',
    })
  })

  it('returns null for anything that is not a JSON object', () => {
    expect(parseJsonContent('not json')).toBeNull()
    expect(parseJsonContent('[1, 2]')).toBeNull()
    expect(parseJsonContent('null')).toBeNull()
    expect(parseJsonContent(undefined)).toBeNull()
  })
})

describe('createOpenRouterSummaryClient', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('fails permanently when no API key is configured', () => {
    let error
    try {
      createOpenRouterSummaryClient({ ...config, apiKey: null })
    } catch (err) {
      error = err
    }

    expect(error).toBeInstanceOf(AppError)
    expect(error.code).toBe('failed-precondition')
    expect(isPermanentTaskError(error)).toBe(true)
  })

  it('requests structured JSON from OpenRouter and returns the parsed result', async () => {
    const create = jest.fn(async () => reply('{"overview":"Done","findings":[]}'))
    const { FakeOpenAI, instances } = fakeOpenAI(create)
    const messages = [{ role: 'user', content: 'hi' }]

    const client = createOpenRouterSummaryClient(config, { OpenAIClass: FakeOpenAI })
    const result = await client.complete(messages)

    expect(client.model).toBe('test/model')
    expect(result).toEqual({ overview: 'Done', findings: [] })
    expect(instances[0].options).toMatchObject({
      apiKey: 'test-key',
      baseURL: OPENROUTER_BASE_URL,
      defaultHeaders: {
        'X-OpenRouter-Title': 'RUXAILAB',
        'HTTP-Referer': 'https://app.test',
      },
    })
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'test/model',
        messages,
        max_tokens: 8000,
        reasoning: { effort: 'low' },
        response_format: {
          type: 'json_schema',
          json_schema: SUMMARY_RESPONSE_SCHEMA,
        },
      }),
    )
  })

  it.each([400, 401, 402, 403, 404])(
    'treats a %i response as permanent',
    async (status) => {
      const { FakeOpenAI } = fakeOpenAI(
        jest.fn(async () => {
          throw providerError(status)
        }),
      )
      const client = createOpenRouterSummaryClient(config, { OpenAIClass: FakeOpenAI })

      const error = await client.complete([]).catch((err) => err)

      expect(error.code).toBe('failed-precondition')
      expect(isPermanentTaskError(error)).toBe(true)
    },
  )

  it.each([429, 500, 503, undefined])(
    'lets the task retry after a %s error',
    async (status) => {
      const { FakeOpenAI } = fakeOpenAI(
        jest.fn(async () => {
          throw providerError(status)
        }),
      )
      const client = createOpenRouterSummaryClient(config, { OpenAIClass: FakeOpenAI })

      const error = await client.complete([]).catch((err) => err)

      expect(error.message).toBe('The summary model is unavailable')
      expect(isPermanentTaskError(error)).toBe(false)
    },
  )

  it('lets the task retry when the response is not valid JSON', async () => {
    const { FakeOpenAI } = fakeOpenAI(
      jest.fn(async () => reply('Here is the summary you asked for.')),
    )
    const client = createOpenRouterSummaryClient(config, { OpenAIClass: FakeOpenAI })

    const error = await client.complete([]).catch((err) => err)

    expect(error.message).toBe('The summary model returned an invalid response')
    expect(isPermanentTaskError(error)).toBe(false)
  })

  it('fails without retrying when the response is cut off', async () => {
    const { FakeOpenAI } = fakeOpenAI(
      jest.fn(async () => reply('{"overview": "cut off', 'length')),
    )
    const client = createOpenRouterSummaryClient(config, { OpenAIClass: FakeOpenAI })

    const error = await client.complete([]).catch((err) => err)

    expect(error.code).toBe('failed-precondition')
    expect(error.message).toBe('The summary model ran out of output tokens')
    expect(isPermanentTaskError(error)).toBe(true)
  })

  it('accepts a complete response even when the model reports the limit', async () => {
    const { FakeOpenAI } = fakeOpenAI(
      jest.fn(async () => reply('{"overview":"Done","findings":[]}', 'length')),
    )
    const client = createOpenRouterSummaryClient(config, { OpenAIClass: FakeOpenAI })

    await expect(client.complete([])).resolves.toEqual({ overview: 'Done', findings: [] })
  })
})
