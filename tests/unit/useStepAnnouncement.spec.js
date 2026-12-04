import {
  getAnnouncementDuration,
  useStepAnnouncement,
} from '@/shared/composables/useStepAnnouncement'
import { animateStepAnnouncement } from '@/shared/utils/animations'

jest.mock('@/shared/utils/animations', () => ({
  animateStepAnnouncement: jest.fn(() => Promise.resolve()),
}))

describe('getAnnouncementDuration', () => {
  it('keeps the 3 second minimum for short titles', () => {
    expect(getAnnouncementDuration('Consent')).toBe(3)
    expect(getAnnouncementDuration('Find the pricing page')).toBe(3)
    expect(getAnnouncementDuration('')).toBe(3)
    expect(getAnnouncementDuration(undefined)).toBe(3)
  })

  it('gives longer titles more time to read', () => {
    const title = 'Open the store and add two items from different categories'
    expect(getAnnouncementDuration(title)).toBeCloseTo(4.6)
  })

  it('caps very long titles at 7 seconds', () => {
    expect(getAnnouncementDuration('word '.repeat(40))).toBe(7)
  })
})

describe('useStepAnnouncement', () => {
  beforeEach(() => {
    animateStepAnnouncement.mockClear()
  })

  it('passes the title-based duration to the animation', async () => {
    const { announce, stepAnnouncementOverlay } = useStepAnnouncement()
    stepAnnouncementOverlay.value = document.createElement('div')
    const title = 'Open the store and add two items from different categories'

    await announce(title, 3)

    expect(animateStepAnnouncement).toHaveBeenCalledWith(
      stepAnnouncementOverlay.value,
      { totalDuration: getAnnouncementDuration(title) },
    )
  })
})
