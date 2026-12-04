import { nextTick, ref } from 'vue'
import { animateStepAnnouncement } from '@/shared/utils/animations'

const MIN_ANNOUNCEMENT_SECONDS = 3
const MAX_ANNOUNCEMENT_SECONDS = 7
// About 1.6s goes to the enter and exit animation; on top of that give
// roughly 200 words per minute of reading time for the title.
const ENTER_EXIT_SECONDS = 1.6
const SECONDS_PER_WORD = 0.3

export const getAnnouncementDuration = (title = '') => {
  const words = String(title ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length
  const duration = ENTER_EXIT_SECONDS + words * SECONDS_PER_WORD
  return Math.min(
    MAX_ANNOUNCEMENT_SECONDS,
    Math.max(MIN_ANNOUNCEMENT_SECONDS, duration),
  )
}

export function useStepAnnouncement(options = {}) {
  const showStepAnnouncement = ref(false)
  const nextStepAnnouncementTitle = ref('')
  const nextStepAnnouncementKicker = ref('')
  const stepAnnouncementOverlay = ref(null)

  const scrollToTop = () => {
    if (typeof options.onScroll === 'function') {
      options.onScroll()
      return
    }

    try {
      window.scrollTo({
        top: 0,
        left: 0,
        behavior: 'auto',
      })
    } catch {
      // jsdom does not implement window.scrollTo
    }

    const target =
      typeof options.scrollTarget === 'function' ? options.scrollTarget() : null
    const element = target?.$el ?? target
    if (element) element.scrollTop = 0
  }

  const announce = async (title, stageNumber, kickerOverride = '') => {
    if (options.scroll) scrollToTop()

    nextStepAnnouncementKicker.value = kickerOverride || `Stage ${stageNumber}`
    nextStepAnnouncementTitle.value = title
    showStepAnnouncement.value = true

    const totalDuration = getAnnouncementDuration(title)
    const safetyHideTimer = window.setTimeout(
      () => {
        showStepAnnouncement.value = false
      },
      (totalDuration + 1.2) * 1000,
    )

    try {
      await nextTick()
      await animateStepAnnouncement(stepAnnouncementOverlay.value, {
        totalDuration,
      })
    } finally {
      window.clearTimeout(safetyHideTimer)
      showStepAnnouncement.value = false

      if (options.scroll) {
        await nextTick()
        scrollToTop()
      }
    }
  }

  const safelyAnnounce = async (title, stageNumber, kickerOverride = '') => {
    try {
      await announce(title, stageNumber, kickerOverride)
    } catch {
      showStepAnnouncement.value = false
    }
  }

  return {
    showStepAnnouncement,
    nextStepAnnouncementTitle,
    nextStepAnnouncementKicker,
    stepAnnouncementOverlay,
    announce,
    safelyAnnounce,
  }
}
