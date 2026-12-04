import i18n from '@/app/plugins/i18n'
import { localizeAgentError } from '@/features/agents/services/localizeAgentError'

jest.mock('@/app/plugins/i18n', () => {
  const { createI18n } = require('vue-i18n')
  return {
    __esModule: true,
    default: createI18n({
      legacy: false,
      locale: 'en',
      fallbackLocale: 'en',
      messages: {
        en: require('@/app/plugins/locales/en.json'),
        es: require('@/app/plugins/locales/es.json'),
      },
    }),
  }
})

const callableError = (reason, params = {}) =>
  Object.assign(new Error(reason), { details: { reason, ...params } })

describe('localizeAgentError', () => {
  afterEach(() => {
    i18n.global.locale.value = 'en'
  })

  it('shows agent errors in English when the UI is in English', () => {
    i18n.global.locale.value = 'en'
    expect(localizeAgentError(callableError('invalidUrl')).message).toBe(
      'The URL is not valid.',
    )
  })

  it('shows agent errors in Spanish when the UI is in Spanish', () => {
    i18n.global.locale.value = 'es'
    expect(localizeAgentError(callableError('invalidUrl')).message).toBe(
      'La URL no es válida.',
    )
  })

  it('fills in values sent with the reason', () => {
    i18n.global.locale.value = 'en'
    expect(
      localizeAgentError(callableError('siteHttpError', { status: 429 }))
        .message,
    ).toBe('The website responded with HTTP 429.')
  })

  it('leaves errors without a known reason unchanged', () => {
    const unknown = callableError('somethingNew')
    const plain = new Error('network down')
    expect(localizeAgentError(unknown).message).toBe('somethingNew')
    expect(localizeAgentError(plain).message).toBe('network down')
    expect(localizeAgentError(undefined)).toBeUndefined()
  })
})
