import { defineComponent, h, nextTick, ref, watch } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { claimDashboardTour } from '@/features/dashboard/services/dashboardTour'

jest.mock('@/features/dashboard/services/dashboardTour', () => ({
  claimDashboardTour: jest.fn(),
}))

beforeEach(() => {
  const seenAccounts = new Set()
  claimDashboardTour.mockImplementation(async (id, alreadySeen, isEligible) => {
    if (seenAccounts.has(id) || !isEligible()) return false
    seenAccounts.add(id)
    return !alreadySeen
  })
})
import { useDashboardTour } from '@/features/dashboard/composables/useDashboardTour'

const wrappers = []
let nextUser = 0
const newUser = () => `tour-user-${++nextUser}`
const storageKey = (userId) => `ruxailab:dashboard-tour:v1:${userId}`

function mountTour(overrides = {}) {
  const state = Object.fromEntries(
    Object.entries({
      userId: newUser(),
      enabled: true,
      loading: false,
      mobile: false,
      drawerOpen: false,
      ...overrides,
    }).map(([key, value]) => [key, ref(value)]),
  )
  let tour
  let activeBeforeMount
  const wrapper = mount(
    defineComponent({
      setup() {
        tour = useDashboardTour(state)
        activeBeforeMount = tour.active.value
        return () => h('div')
      },
    }),
  )
  wrappers.push(wrapper)
  return { state, tour, wrapper, activeBeforeMount }
}

afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  jest.restoreAllMocks()
  window.localStorage.clear()
})

describe('dashboard tour lifecycle', () => {
  it('does not show the tour when the account check fails', async () => {
    claimDashboardTour.mockRejectedValue(new Error('offline'))
    const { tour, state } = mountTour()
    await nextTick()
    await flushPromises()
    expect(tour.active.value).toBe(false)
    expect(
      window.localStorage.getItem(storageKey(state.userId.value)),
    ).toBeNull()
  })

  it('does not open a pending tour after leaving the dashboard', async () => {
    let resolveClaim
    claimDashboardTour.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveClaim = resolve
        }),
    )
    const { tour, state } = mountTour()
    await nextTick()
    state.enabled.value = false
    await nextTick()
    resolveClaim(true)
    await flushPromises()
    expect(tour.active.value).toBe(false)
  })

  it('offers the tour only after mounting on a ready dashboard with an identified user', async () => {
    const { state, tour, activeBeforeMount } = mountTour({
      userId: null,
      enabled: false,
      loading: true,
    })
    expect(activeBeforeMount).toBe(false)
    await nextTick()
    await flushPromises()
    expect(tour.active.value).toBe(false)

    state.userId.value = newUser()
    await nextTick()
    await flushPromises()
    expect(tour.active.value).toBe(false)

    state.enabled.value = true
    await nextTick()
    await flushPromises()
    expect(tour.active.value).toBe(false)
    expect(claimDashboardTour).not.toHaveBeenCalled()

    state.loading.value = false
    await nextTick()
    await flushPromises()
    expect(tour.active.value).toBe(true)
    expect(window.localStorage.getItem(storageKey(state.userId.value))).toBe(
      'started',
    )
  })

  it.each(['completed', 'dismissed'])(
    'remembers a %s tour across dashboard visits',
    async (status) => {
      const userId = newUser()
      const first = mountTour({ userId })
      await nextTick()
      await flushPromises()
      expect(first.tour.active.value).toBe(true)

      first.tour.close(status)
      expect(first.tour.active.value).toBe(false)
      expect(window.localStorage.getItem(storageKey(userId))).toBe(status)
      first.wrapper.unmount()

      const returning = mountTour({ userId })
      await nextTick()
      await flushPromises()
      expect(returning.tour.active.value).toBe(false)

      const differentAccount = mountTour()
      await nextTick()
      await flushPromises()
      expect(differentAccount.tour.active.value).toBe(true)
    },
  )

  it.each(['started', 'completed', 'dismissed'])(
    'does not replay a previously %s tour',
    async (status) => {
      const userId = newUser()
      window.localStorage.setItem(storageKey(userId), status)
      const { tour, state } = mountTour({ userId })
      await nextTick()
      await flushPromises()
      expect(tour.active.value).toBe(false)

      state.loading.value = true
      await nextTick()
      state.loading.value = false
      await flushPromises()
      expect(tour.active.value).toBe(false)
      expect(claimDashboardTour).toHaveBeenCalledTimes(1)
      expect(window.localStorage.getItem(storageKey(userId))).toBe(status)
    },
  )

  it('remembers dismissal for the session if browser storage is blocked', async () => {
    const userId = newUser()
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Storage is blocked')
    })
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Storage is blocked')
    })
    const first = mountTour({ userId })
    await nextTick()
    await flushPromises()
    expect(first.tour.active.value).toBe(true)
    expect(() => first.tour.close()).not.toThrow()
    first.wrapper.unmount()

    const returning = mountTour({ userId })
    await nextTick()
    await flushPromises()
    expect(returning.tour.active.value).toBe(false)
  })

  it.each([false, true])(
    'reveals mobile targets and restores the original drawer state (%s)',
    async (drawerOpen) => {
      const { state, tour } = mountTour({ mobile: true, drawerOpen })
      await nextTick()
      await flushPromises()

      await tour.prepareStep({ sidebar: true })
      expect(state.drawerOpen.value).toBe(true)
      await tour.prepareStep({ sidebar: false })
      expect(state.drawerOpen.value).toBe(false)

      tour.close()
      expect(state.drawerOpen.value).toBe(drawerOpen)
      await tour.prepareStep({ sidebar: !drawerOpen })
      expect(state.drawerOpen.value).toBe(drawerOpen)
    },
  )

  it('reveals the current sidebar target when a desktop tour becomes mobile', async () => {
    const { state, tour } = mountTour()
    await nextTick()
    await flushPromises()
    await tour.prepareStep({ sidebar: true })
    expect(state.drawerOpen.value).toBe(false)

    // The navigation drawer resets its model after switching to temporary mode.
    const stopDrawerReset = watch(state.mobile, () =>
      nextTick(() => {
        state.drawerOpen.value = false
      }),
    )
    state.mobile.value = true
    await nextTick()
    await flushPromises()
    stopDrawerReset()
    expect(state.drawerOpen.value).toBe(true)
    await tour.prepareStep({ sidebar: false })
    expect(state.drawerOpen.value).toBe(false)

    tour.close()
    state.mobile.value = false
    await nextTick()
    await flushPromises()
    state.mobile.value = true
    await nextTick()
    await flushPromises()
    expect(state.drawerOpen.value).toBe(false)
  })

  it('dismisses and restores the drawer when navigating away from the dashboard', async () => {
    const { state, tour } = mountTour({ mobile: true })
    await nextTick()
    await flushPromises()
    await tour.prepareStep({ sidebar: true })

    state.enabled.value = false
    await nextTick()
    await flushPromises()
    expect(tour.active.value).toBe(false)
    expect(state.drawerOpen.value).toBe(false)
    expect(window.localStorage.getItem(storageKey(state.userId.value))).toBe(
      'dismissed',
    )

    state.enabled.value = true
    await nextTick()
    await flushPromises()
    expect(tour.active.value).toBe(false)
  })

  it('attributes dismissal to the original account when the signed-in user changes', async () => {
    const previousUser = newUser()
    const nextUserId = newUser()
    window.localStorage.setItem(storageKey(nextUserId), 'completed')
    const { state, tour } = mountTour({ userId: previousUser, mobile: true })
    await nextTick()
    await flushPromises()
    await tour.prepareStep({ sidebar: true })

    state.userId.value = nextUserId
    await nextTick()
    await flushPromises()
    expect(tour.active.value).toBe(false)
    expect(state.drawerOpen.value).toBe(false)
    expect(window.localStorage.getItem(storageKey(previousUser))).toBe(
      'dismissed',
    )
    expect(window.localStorage.getItem(storageKey(nextUserId))).toBe(
      'completed',
    )
  })

  it('restores the drawer and remembers an interrupted tour when unmounted', async () => {
    const { state, tour, wrapper } = mountTour({ mobile: true })
    await nextTick()
    await flushPromises()
    await tour.prepareStep({ sidebar: true })

    wrapper.unmount()
    expect(tour.active.value).toBe(false)
    expect(state.drawerOpen.value).toBe(false)
    expect(window.localStorage.getItem(storageKey(state.userId.value))).toBe(
      'dismissed',
    )
  })
})
