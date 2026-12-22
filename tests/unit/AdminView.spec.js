import { reactive, ref } from 'vue'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { useRouter, useRoute } from 'vue-router'
import { useStore } from 'vuex'
import { useI18n } from 'vue-i18n'
import { useDisplay } from 'vuetify'
import { claimDashboardTour } from '@/features/dashboard/services/dashboardTour'

jest.mock('@/features/dashboard/services/dashboardTour', () => ({
  claimDashboardTour: jest.fn(),
}))

jest.mock('vue-router', () => ({ useRouter: jest.fn(), useRoute: jest.fn() }))
jest.mock('vuex', () => ({ useStore: jest.fn() }))
jest.mock('vuetify', () => ({ useDisplay: jest.fn() }))

jest.mock('vue-i18n', () => ({
  ...jest.requireActual('vue-i18n'),
  useI18n: jest.fn(),
}))

// AdminView only hosts these as placeholders; stubbing them keeps the real
// views, Firebase and Vuetify out of the import graph.
const navbarSections = [
  'SessionsSection',
  'TemplatesSection',
  'StudiesSection',
  'CommunityStudiesSection',
  'CommunityTemplatesSection',
  'StorageSection',
  'AgentsSection',
  'CommunityAgentsSection',
]

const stubbedViews = [
  '@/features/auth/views/ProfileView.vue',
  '@/features/notifications/views/NotificationPage.vue',
  '@/features/dashboard/views/DashboardView.vue',
  ...navbarSections.map(
    (name) => `@/features/navigation/components/navbarSections/${name}.vue`,
  ),
]

const deferred = () => {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('AdminView', () => {
  let AdminView
  let store
  let route
  let router
  let addListener
  let removeListener
  let errorHandler
  let nextTourUser = 0
  const newTourUser = () => ({ id: `admin-tour-user-${++nextTourUser}` })
  const tourStorageKey = (id) => `ruxailab:dashboard-tour:v1:${id}`

  beforeAll(async () => {
    stubbedViews.forEach((path) =>
      jest.doMock(path, () => ({
        name: path.split('/').pop().replace('.vue', ''),
        template: '<div />',
      })),
    )
    jest.doMock('@/features/navigation/utils', () => ({
      DashboardSidebar: {
        name: 'DashboardSidebar',
        props: ['activeSection', 'activeSubSection'],
        template: '<div />',
      },
    }))

    AdminView = (await import('@/features/navigation/views/AdminView.vue'))
      .default
  })

  beforeEach(() => {
    const seenAccounts = new Set()
    claimDashboardTour.mockImplementation(
      async (id, alreadySeen, isEligible) => {
        if (seenAccounts.has(id) || !isEligible()) return false
        seenAccounts.add(id)
        return !alreadySeen
      },
    )
    store = {
      getters: reactive({
        sessions: [],
        tests: [],
        user: null,
        loading: false,
      }),
      dispatch: jest.fn().mockResolvedValue(),
    }
    useStore.mockReturnValue(store)
    route = reactive({ path: '/admin', query: {} })
    router = {
      push: jest.fn(({ query }) => {
        route.query = query
      }),
    }
    useRouter.mockReturnValue(router)
    useRoute.mockReturnValue(route)
    useI18n.mockReturnValue({ t: (key) => key })
    useDisplay.mockReturnValue({ mobile: ref(false) })

    errorHandler = jest.fn()
    addListener = jest.spyOn(window, 'addEventListener')
    removeListener = jest.spyOn(window, 'removeEventListener')
  })

  afterEach(() => {
    addListener.mockRestore()
    removeListener.mockRestore()
    window.localStorage.clear()
  })

  const mountView = () =>
    shallowMount(AdminView, {
      global: {
        mocks: { $t: (key) => key },
        config: { errorHandler },
        stubs: {
          VIcon: { template: '<i />' },
          VMain: { template: '<main><slot /></main>' },
          VContainer: { template: '<div><slot /></div>' },
          VBtn: {
            props: ['disabled'],
            template: '<button :disabled="disabled"><slot /></button>',
          },
        },
      },
    })

  const handlersFor = (spy, event) =>
    spy.mock.calls.filter(([type]) => type === event).map(([, fn]) => fn)

  const dispatchChangeSection = (section) =>
    window.dispatchEvent(new CustomEvent('change-section', { detail: section }))

  // "View all" switches the section and the toolbar button opens the drawer.
  const expectButtonsToWork = (wrapper) => {
    expect(wrapper.vm.drawerOpen).toBe(false)
    dispatchChangeSection('studies')
    expect(router.push).toHaveBeenCalledWith({
      query: expect.objectContaining({ section: 'studies' }),
    })
    window.dispatchEvent(new Event('toggle-dashboard-drawer'))
    expect(wrapper.vm.drawerOpen).toBe(true)
  }

  // Every listener added on window was removed again, using the same handler.
  const expectListenersRemoved = () => {
    for (const event of ['change-section', 'toggle-dashboard-drawer']) {
      const added = handlersFor(addListener, event)
      expect(added).toHaveLength(1)
      expect(handlersFor(removeListener, event)).toEqual(added)
    }
  }

  it('switches section on change-section and toggles the drawer on toggle-dashboard-drawer', async () => {
    const wrapper = mountView()
    await flushPromises()

    expectButtonsToWork(wrapper)

    wrapper.unmount()
  })

  it('returns to the dashboard from the sidebar after "View all"', async () => {
    route.query = { section: 'dashboard' }
    const wrapper = mountView()
    await flushPromises()
    const sidebar = wrapper.findComponent({ name: 'DashboardSidebar' })

    dispatchChangeSection('studies')
    await flushPromises()
    expect(route.query.section).toBe('studies')
    expect(wrapper.vm.activeSection).toBe('studies')

    sidebar.vm.$emit('navigate', { sectionId: 'dashboard' })
    await flushPromises()
    expect(route.query.section).toBe('dashboard')
    expect(wrapper.vm.activeSection).toBe('dashboard')

    wrapper.unmount()
  })

  it.each([
    { section: 'studies' },
    { section: 'community', subsection: 'community-studies' },
  ])('restores Dashboard when navigation removes query parameters: %j', async (query) => {
    const wrapper = mountView()
    await flushPromises()

    route.query = query
    await flushPromises()
    const sidebar = wrapper.findComponent({ name: 'DashboardSidebar' })
    expect(sidebar.props('activeSection')).toBe(query.section)

    // The logo and browser Back both return to /admin without a query.
    route.query = {}
    await flushPromises()

    expect(sidebar.props('activeSection')).toBe('dashboard')
    expect(sidebar.props('activeSubSection')).toBeNull()
    expect(wrapper.findComponent({ name: 'DashboardView' }).exists()).toBe(true)

    wrapper.unmount()
  })

  it('removes the exact listeners it registered when unmounted', async () => {
    const wrapper = mountView()
    await flushPromises()
    wrapper.unmount()

    expectListenersRemoved()
  })

  it('does not accumulate listeners across repeated visits', async () => {
    for (let visit = 0; visit < 3; visit++) {
      const wrapper = mountView()
      await flushPromises()
      wrapper.unmount()
    }

    for (const event of ['change-section', 'toggle-dashboard-drawer']) {
      expect(handlersFor(addListener, event)).toHaveLength(3)
      expect(handlersFor(removeListener, event)).toHaveLength(3)
    }
  })

  it('wires the buttons before the initial fetch has finished', async () => {
    const pendingFetch = deferred()
    store.dispatch.mockReturnValue(pendingFetch.promise)

    const wrapper = mountView()

    // Nothing has resolved yet, but "View all" and the drawer already work.
    expectButtonsToWork(wrapper)

    pendingFetch.resolve()
    await flushPromises()
    wrapper.unmount()
  })

  it('keeps the buttons working when the initial fetch fails', async () => {
    const fetchError = new Error('network down')
    store.dispatch.mockImplementation((action) =>
      action === 'fetchUserSessions'
        ? Promise.reject(fetchError)
        : Promise.resolve(),
    )

    const wrapper = mountView()
    await flushPromises()

    // The failure still surfaces through Vue's error handling...
    expect(errorHandler).toHaveBeenCalledWith(
      fetchError,
      expect.anything(),
      expect.any(String),
    )

    // ...but it no longer leaves the window listeners unregistered.
    expectButtonsToWork(wrapper)

    wrapper.unmount()
  })

  it('leaves no listeners behind when unmounted before the fetch finishes', async () => {
    const pendingFetch = deferred()
    store.dispatch.mockReturnValue(pendingFetch.promise)

    const wrapper = mountView()
    wrapper.unmount()
    pendingFetch.resolve()
    await flushPromises()

    expectListenersRemoved()
  })

  it('waits for both initial requests before offering all six tour steps', async () => {
    store.getters.user = newTourUser()
    const studies = deferred()
    const sessions = deferred()
    store.dispatch.mockImplementation((action) => {
      if (action === 'getTestsAdminByUser') return studies.promise
      if (action === 'fetchUserSessions') return sessions.promise
      return Promise.resolve()
    })
    const wrapper = mountView()
    await flushPromises()
    expect(wrapper.findComponent({ name: 'DashboardTour' }).exists()).toBe(
      false,
    )

    studies.resolve()
    await flushPromises()
    expect(wrapper.findComponent({ name: 'DashboardTour' }).exists()).toBe(
      false,
    )

    sessions.resolve()
    await flushPromises()
    const tour = wrapper.findComponent({ name: 'DashboardTour' })
    expect(tour.exists()).toBe(true)
    expect(tour.props('steps')).toEqual(
      ['overview', 'create', 'studies', 'templates', 'sessions', 'help'].map(
        (id) => ({
          id,
          target: `[data-dashboard-tour="${id}"]`,
          title: `Dashboard.tour.steps.${id}.title`,
          description: `Dashboard.tour.steps.${id}.description`,
          sidebar: ['create', 'studies', 'templates', 'sessions'].includes(id),
        }),
      ),
    )
    wrapper.unmount()
  })

  it.each(['completed', 'dismissed'])(
    'shows the tour only once when the first visit ends as %s',
    async (status) => {
      store.getters.user = newTourUser()
      const wrapper = mountView()
      await flushPromises()
      const tour = wrapper.getComponent({ name: 'DashboardTour' })
      tour.vm.$emit('close', status)
      await flushPromises()
      expect(wrapper.findComponent({ name: 'DashboardTour' }).exists()).toBe(
        false,
      )
      expect(wrapper.text()).not.toContain('Dashboard.tour.takeTour')

      route.query = { section: 'studies' }
      await flushPromises()
      route.query = {}
      await flushPromises()
      expect(wrapper.findComponent({ name: 'DashboardTour' }).exists()).toBe(
        false,
      )
      expect(wrapper.text()).not.toContain('Dashboard.tour.takeTour')
      expect(claimDashboardTour).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    },
  )

  it('does not offer a restart button for a remembered tour', async () => {
    const user = newTourUser()
    store.getters.user = user
    window.localStorage.setItem(tourStorageKey(user.id), 'dismissed')
    const wrapper = mountView()
    await flushPromises()
    expect(wrapper.findComponent({ name: 'DashboardTour' }).exists()).toBe(
      false,
    )
    expect(
      wrapper
        .findAll('button')
        .some((button) => button.text().includes('Dashboard.tour.takeTour')),
    ).toBe(false)
    expect(claimDashboardTour).toHaveBeenCalledWith(
      user.id,
      true,
      expect.any(Function),
    )
    wrapper.unmount()
  })

  it('does not show an account tour already seen on another device', async () => {
    store.getters.user = newTourUser()
    claimDashboardTour.mockResolvedValue(false)
    const wrapper = mountView()
    await flushPromises()
    expect(claimDashboardTour).toHaveBeenCalledWith(
      store.getters.user.id,
      false,
      expect.any(Function),
    )
    expect(wrapper.findComponent({ name: 'DashboardTour' }).exists()).toBe(
      false,
    )
    wrapper.unmount()
  })

  it('mounts a fresh tour when switching to another new account', async () => {
    const firstUser = newTourUser()
    store.getters.user = firstUser
    const wrapper = mountView()
    await flushPromises()
    const firstTour = wrapper.findComponent({ name: 'DashboardTour' }).vm

    store.getters.user = newTourUser()
    await flushPromises()
    const nextTour = wrapper.findComponent({ name: 'DashboardTour' })
    expect(nextTour.exists()).toBe(true)
    expect(nextTour.vm).not.toBe(firstTour)
    expect(window.localStorage.getItem(tourStorageKey(firstUser.id))).toBe(
      'dismissed',
    )
    expect(
      window.localStorage.getItem(tourStorageKey(store.getters.user.id)),
    ).toBe('started')
    wrapper.unmount()
  })

  it('offers the tour when returning from studies to bare /admin', async () => {
    store.getters.user = newTourUser()
    route.query = { section: 'studies' }
    const wrapper = mountView()
    await flushPromises()
    expect(wrapper.vm.activeSection).toBe('studies')
    expect(wrapper.findComponent({ name: 'DashboardTour' }).exists()).toBe(
      false,
    )

    route.query = {}
    await flushPromises()
    expect(wrapper.vm.activeSection).toBe('dashboard')
    expect(wrapper.findComponent({ name: 'DashboardTour' }).exists()).toBe(true)

    route.query = { section: 'templates' }
    await flushPromises()
    expect(wrapper.findComponent({ name: 'DashboardTour' }).exists()).toBe(
      false,
    )
    wrapper.unmount()
  })

  it('still offers the tour when an initial data request fails', async () => {
    store.getters.user = newTourUser()
    store.dispatch.mockImplementation((action) =>
      action === 'fetchUserSessions'
        ? Promise.reject(new Error('network down'))
        : Promise.resolve(),
    )
    const wrapper = mountView()
    await flushPromises()
    expect(errorHandler).toHaveBeenCalled()
    expect(wrapper.findComponent({ name: 'DashboardTour' }).exists()).toBe(true)
    wrapper.unmount()
  })
})
