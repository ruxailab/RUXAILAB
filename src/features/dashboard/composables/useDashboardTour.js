import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

// Keep the choice for this session even when browser storage is unavailable.
const rememberedUsers = new Set()
const storageKey = (userId) => `ruxailab:dashboard-tour:v1:${userId}`

function hasSeenTour(userId) {
  if (rememberedUsers.has(userId)) return true
  try {
    const status = window.localStorage.getItem(storageKey(userId))
    return status === 'completed' || status === 'dismissed'
  } catch {
    return false
  }
}

function rememberTour(userId, status) {
  rememberedUsers.add(userId)
  try {
    window.localStorage.setItem(storageKey(userId), status)
  } catch {
    // The in-memory choice still prevents repeated prompts during this session.
  }
}

export function useDashboardTour({
  userId,
  enabled,
  loading,
  mobile,
  drawerOpen,
}) {
  const active = ref(false)
  const mounted = ref(false)
  let tourUserId = null
  let previousDrawerState = false
  let currentStep = null

  function start() {
    if (active.value || !enabled.value || loading.value || !userId.value) return
    tourUserId = userId.value
    previousDrawerState = drawerOpen.value
    active.value = true
  }

  function close(status = 'dismissed') {
    if (!active.value) return
    rememberTour(tourUserId, status === 'completed' ? 'completed' : 'dismissed')
    active.value = false
    drawerOpen.value = previousDrawerState
    tourUserId = null
    currentStep = null
  }

  async function prepareStep(step) {
    if (!active.value) return
    currentStep = step
    if (mobile.value) drawerOpen.value = Boolean(step.sidebar)
    await nextTick()
  }

  watch(mobile, () => {
    if (active.value && currentStep && mobile.value) {
      drawerOpen.value = Boolean(currentStep.sidebar)
    }
  })

  watch(
    [mounted, userId, enabled, loading],
    () => {
      if (active.value && (!enabled.value || tourUserId !== userId.value)) {
        close()
      }
      if (
        mounted.value &&
        enabled.value &&
        !loading.value &&
        userId.value &&
        !hasSeenTour(userId.value)
      ) {
        start()
      }
    },
    { flush: 'post' },
  )

  onMounted(() => {
    mounted.value = true
  })
  onBeforeUnmount(() => close())

  return { active, start, close, prepareStep }
}
