import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { claimDashboardTour } from '../services/dashboardTour'

// Keep the choice for this session even when browser storage is unavailable.
const rememberedUsers = new Set()
const storageKey = (userId) => `ruxailab:dashboard-tour:v1:${userId}`

function hasSeenTour(userId) {
  if (rememberedUsers.has(userId)) return true
  try {
    const status = window.localStorage.getItem(storageKey(userId))
    return ['started', 'completed', 'dismissed'].includes(status)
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

  const checkedUsers = new Set()
  let pendingUserId = null
  let disposed = false

  async function start() {
    const id = userId.value
    const isEligible = () =>
      !disposed &&
      mounted.value &&
      !active.value &&
      enabled.value &&
      !loading.value &&
      userId.value === id
    if (!id || !isEligible() || pendingUserId === id || checkedUsers.has(id))
      return
    pendingUserId = id
    try {
      const shouldShow = await claimDashboardTour(
        id,
        hasSeenTour(id),
        isEligible,
      )
      if (!isEligible()) return
      checkedUsers.add(id)
      if (!shouldShow) return
      tourUserId = id
      previousDrawerState = drawerOpen.value
      rememberTour(id, 'started')
      active.value = true
    } catch {
      // Wait for a later visit rather than risk replaying a tour while offline.
    } finally {
      if (pendingUserId === id) pendingUserId = null
    }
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

  watch(
    mobile,
    async () => {
      // Vuetify closes the drawer on the next tick when it becomes temporary.
      await nextTick()
      if (active.value && currentStep && mobile.value) {
        drawerOpen.value = Boolean(currentStep.sidebar)
      }
    },
    { flush: 'post' },
  )

  watch(
    [mounted, userId, enabled, loading],
    () => {
      if (active.value && (!enabled.value || tourUserId !== userId.value)) {
        close()
      }
      if (mounted.value && enabled.value && !loading.value && userId.value) {
        void start()
      }
    },
    { flush: 'post' },
  )

  onMounted(() => {
    mounted.value = true
  })
  onBeforeUnmount(() => {
    disposed = true
    close()
  })

  return { active, start, close, prepareStep }
}
