import { buildBrowserSignalCaptureOpenUrl } from '@/ux/UserTest/utils/browserSignalCaptureUrl'

describe('buildBrowserSignalCaptureOpenUrl', () => {
  const originalEnabled = process.env.VUE_APP_BROWSER_SIGNAL_CAPTURE_ENABLED
  const originalUrl = process.env.VUE_APP_BROWSER_SIGNAL_CAPTURE_URL

  beforeEach(() => {
    process.env.VUE_APP_BROWSER_SIGNAL_CAPTURE_ENABLED = 'true'
    process.env.VUE_APP_BROWSER_SIGNAL_CAPTURE_URL = 'http://capture.test/'
  })

  afterAll(() => {
    process.env.VUE_APP_BROWSER_SIGNAL_CAPTURE_ENABLED = originalEnabled
    process.env.VUE_APP_BROWSER_SIGNAL_CAPTURE_URL = originalUrl
  })

  it('returns the task link when mouse tracking is off', () => {
    expect(
      buildBrowserSignalCaptureOpenUrl({
        taskLinkUrl: 'https://example.com',
        hasMouseTracking: false,
      }),
    ).toBe('https://example.com')
  })

  it('omits token fields in preview mode', () => {
    const url = buildBrowserSignalCaptureOpenUrl({
      taskLinkUrl: 'https://example.com/app',
      hasMouseTracking: true,
      preview: true,
      token: 'abc',
      captureSessionId: 'sess',
      studyId: 'study',
      taskIndex: 0,
    })
    expect(url).toBe(
      'http://capture.test/?url=https%3A%2F%2Fexample.com%2Fapp',
    )
  })

  it('includes auth params for live capture', () => {
    const url = buildBrowserSignalCaptureOpenUrl({
      taskLinkUrl: 'https://example.com/app',
      hasMouseTracking: true,
      preview: false,
      token: 'tok',
      captureSessionId: 'sess-1',
      studyId: 'study-1',
      taskIndex: 2,
    })
    const parsed = new URL(url)
    expect(parsed.origin).toBe('http://capture.test')
    expect(parsed.searchParams.get('url')).toBe('https://example.com/app')
    expect(parsed.searchParams.get('token')).toBe('tok')
    expect(parsed.searchParams.get('captureSessionId')).toBe('sess-1')
    expect(parsed.searchParams.get('studyId')).toBe('study-1')
    expect(parsed.searchParams.get('taskIndex')).toBe('2')
  })
})
