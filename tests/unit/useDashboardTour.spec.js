import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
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
  it('offers the tour only after mounting on a ready dashboard with an identified user', async () => {
    const { state, tour, activeBeforeMount } = mountTour({
      userId: null,
      enabled: false,
      loading: true,
    })
    expect(activeBeforeMount).toBe(false)
    await nextTick()
    expect(tour.active.value).toBe(false)

    state.userId.value = newUser()
    await nextTick()
    expect(tour.active.value).toBe(false)

    state.enabled.value = true
    await nextTick()
    expect(tour.active.value).toBe(false)
    tour.start()
    expect(tour.active.value).toBe(false)

    state.loading.value = false
    await nextTick()
    expect(tour.active.value).toBe(true)
  })

  it.each(['completed', 'dismissed'])(
    'remembers a %s tour across dashboard visits',
    async (status) => {
      const userId = newUser()
      const first = mountTour({ userId })
      await nextTick()
      expect(first.tour.active.value).toBe(true)

      first.tour.close(status)
      expect(first.tour.active.value).toBe(false)
      expect(window.localStorage.getItem(storageKey(userId))).toBe(status)
      first.wrapper.unmount()

      const returning = mountTour({ userId })
      await nextTick()
      expect(returning.tour.active.value).toBe(false)

      const differentAccount = mountTour()
      await nextTick()
      expect(differentAccount.tour.active.value).toBe(true)
    },
  )

  it.each(['completed', 'dismissed'])(
    'reads a previously stored %s choice and allows a manual restart',
    async (status) => {
      const userId = newUser()
      window.localStorage.setItem(storageKey(userId), status)
      const { tour } = mountTour({ userId })
      await nextTick()
      expect(tour.active.value).toBe(false)

      tour.start()
      expect(tour.active.value).toBe(true)
      tour.close('completed')
      expect(window.localStorage.getItem(storageKey(userId))).toBe('completed')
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
    expect(first.tour.active.value).toBe(true)
    expect(() => first.tour.close()).not.toThrow()
    first.wrapper.unmount()

    const returning = mountTour({ userId })
    await nextTick()
    expect(returning.tour.active.value).toBe(false)
    returning.tour.start()
    expect(returning.tour.active.value).toBe(true)
  })

  it.each([false, true])(
    'reveals mobile targets and restores the original drawer state (%s)',
    async (drawerOpen) => {
      const { state, tour } = mountTour({ mobile: true, drawerOpen })
      await nextTick()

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
    await tour.prepareStep({ sidebar: true })
    expect(state.drawerOpen.value).toBe(false)

    state.mobile.value = true
    await nextTick()
    expect(state.drawerOpen.value).toBe(true)
    await tour.prepareStep({ sidebar: false })
    expect(state.drawerOpen.value).toBe(false)

    tour.close()
    state.mobile.value = false
    await nextTick()
    state.mobile.value = true
    await nextTick()
    expect(state.drawerOpen.value).toBe(false)
  })

  it('dismisses and restores the drawer when navigating away from the dashboard', async () => {
    const { state, tour } = mountTour({ mobile: true })
    await nextTick()
    await tour.prepareStep({ sidebar: true })

    state.enabled.value = false
    await nextTick()
    expect(tour.active.value).toBe(false)
    expect(state.drawerOpen.value).toBe(false)
    expect(window.localStorage.getItem(storageKey(state.userId.value))).toBe(
      'dismissed',
    )

    tour.start()
    expect(tour.active.value).toBe(false)
    state.enabled.value = true
    await nextTick()
    expect(tour.active.value).toBe(false)
  })

  it('attributes dismissal to the original account when the signed-in user changes', async () => {
    const previousUser = newUser()
    const nextUserId = newUser()
    window.localStorage.setItem(storageKey(nextUserId), 'completed')
    const { state, tour } = mountTour({ userId: previousUser, mobile: true })
    await nextTick()
    await tour.prepareStep({ sidebar: true })

    state.userId.value = nextUserId
    await nextTick()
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
    await tour.prepareStep({ sidebar: true })

    wrapper.unmount()
    expect(tour.active.value).toBe(false)
    expect(state.drawerOpen.value).toBe(false)
    expect(window.localStorage.getItem(storageKey(state.userId.value))).toBe(
      'dismissed',
    )
  })
})
