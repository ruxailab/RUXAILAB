import { flushPromises, shallowMount } from '@vue/test-utils'
import { reactive } from 'vue'
import { createI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { collection, doc, getDocFromServer, getDocsFromServer } from 'firebase/firestore'
import UserDetailView from '@/features/super/UserDetailView.vue'
import en from '@/app/plugins/locales/en.json'
import UserNotifications from '@/features/super/UserNotifications.vue'

jest.mock('vue-router', () => ({ useRoute: jest.fn(), useRouter: jest.fn() }))
jest.mock('@/app/plugins/firebase', () => ({ db: {} }))
jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  doc: jest.fn(),
  getDocFromServer: jest.fn(),
  getDocsFromServer: jest.fn(),
}))

const profile = {
  username: 'Selected user',
  email: 'user@example.com',
  storageUsageMB: 2048,
  myTests: { staff: {}, missingTest: { testTitle: 'Deleted test' } },
  myAnswers: { history: {}, staff: {}, missingResult: { testTitle: 'Deleted result' } },
}
const studies = [
  { id: 'owned', testTitle: 'Owned study', testType: 'HEURISTIC', testAdmin: { userDocId: 'user-1' } },
  {
    id: 'staff', testType: 'USER', subType: 'USER_MODERATED',
    cooperators: [{ email: 'USER@example.com', accepted: true }],
    studyRoleMap: { 'user-1': 0 },
  },
  { id: 'history', testType: 'HEURISTIC' },
  { id: 'pending', testType: 'FOCUS_GROUP' },
  { id: 'accepted', testType: 'CARD_SORTING' },
  { id: 'rejected', cooperators: [{ userDocId: 'user-1', status: 'rejected' }] },
  { id: 'roleOnly', studyRoleMap: { 'user-1': 0 } },
  { id: 'unrelated' },
]
const snapshot = (data) => ({ exists: () => true, data: () => data })
const querySnapshot = (records) => ({
  docs: records.map((record) => ({ id: record.id, data: () => record })),
})

describe('Superadmin user detail page', () => {
  let route
  let router
  let wrapper

  beforeEach(() => {
    route = reactive({ query: {} })
    router = {
      replace: jest.fn(({ query }) => { route.query = query }),
    }
    useRoute.mockReturnValue(route)
    useRouter.mockReturnValue(router)
    doc.mockImplementation((db, ...segments) => segments.join('/'))
    collection.mockImplementation((db, ...segments) => segments.join('/'))
    getDocFromServer.mockResolvedValue(snapshot(profile))
    getDocsFromServer.mockImplementation(async (path) => {
      if (path === 'tests') return querySnapshot(studies)
      if (path === 'tests/pending/participants') {
        return querySnapshot([{ email: ' user@EXAMPLE.com ', status: 'pending' }])
      }
      if (path === 'tests/accepted/participants') {
        return querySnapshot([{ userDocId: 'user-1', acceptedDate: 123 }])
      }
      return querySnapshot([])
    })
  })

  afterEach(() => wrapper?.unmount())

  const mountView = () => {
    wrapper = shallowMount(UserDetailView, {
      props: { userId: 'user-1' },
      global: {
        plugins: [createI18n({ legacy: false, locale: 'en', messages: { en } })],
        renderStubDefaultSlot: true,
        stubs: {
          RawDataPanel: false,
          VMain: true,
          VContainer: true,
          VBtn: {
            name: 'VBtn',
            props: ['to', 'disabled'],
            emits: ['click'],
            template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
          },
          VChip: true,
          VAlert: true,
          VProgressLinear: true,
          VProgressCircular: true,
          VCard: true,
          VTabs: { name: 'VTabs', props: ['modelValue'], emits: ['update:modelValue'], template: '<div><slot /></div>' },
          VTab: true,
          VDivider: true,
          VTextField: true,
          VIcon: true,
          VDataTable: {
            props: ['items', 'headers', 'search', 'loading'],
            template: `
              <div>
                <div v-for="item in items" :key="item.id" :data-row="item.id">
                  <slot name="item.testTitle" :item="item" />
                  <slot name="item.actions" :item="item" />
                </div>
              </div>`,
          },
        },
      },
    })
    return wrapper
  }
  const listedStudies = () => wrapper.findComponent('.user-studies-table').props('items')
  const selectTab = async (value) => {
    wrapper.findComponent({ name: 'VTabs' }).vm.$emit('update:modelValue', value)
    await flushPromises()
  }

  it('loads a directly opened page without relying on dashboard state', async () => {
    mountView()
    await flushPromises()

    expect(getDocFromServer).toHaveBeenCalledWith('users/user-1')
    expect(getDocsFromServer).toHaveBeenCalledWith('tests')
    expect(wrapper.text()).toContain('Selected user')
    expect(wrapper.text()).toContain('2 GB')
    expect(listedStudies().map((study) => study.id)).toEqual([
      'owned', 'staff', 'roleOnly', 'missingTest',
    ])
    expect(listedStudies().find((study) => study.id === 'missingTest').unavailable).toBe(true)
  })

  it('separates results from pending invitations and legacy staff memberships', async () => {
    mountView()
    await flushPromises()
    await selectTab('results')

    expect(route.query.tab).toBe('results')
    expect(listedStudies().map((study) => study.id)).toEqual(['history', 'accepted', 'missingResult'])
    const buttons = wrapper.findAllComponents({ name: 'VBtn' })
    const resultsButton = buttons.find((button) => button.attributes('aria-label') === 'View study results')
    expect(resultsButton.props('to')).toEqual({ name: 'HeuristicAnswerView', params: { id: 'history' } })
  })

  it('shows invitation statuses separately and preserves the selected tab in the URL', async () => {
    route.query = { tab: 'invitations', keep: 'value' }
    mountView()
    await flushPromises()

    expect(listedStudies().map((study) => study.id)).toEqual(['staff', 'pending', 'accepted', 'rejected'])
    expect(listedStudies().find((study) => study.id === 'pending').invitations).toEqual(['pending'])
    expect(listedStudies().find((study) => study.id === 'rejected').invitations).toEqual(['rejected'])
    await selectTab('tests')
    expect(router.replace).toHaveBeenCalledWith({ query: { tab: 'tests', keep: 'value' } })
  })

  it('opens the Notifications tab directly for the selected user', async () => {
    route.query.tab = 'notifications'
    mountView()
    await flushPromises()

    expect(wrapper.findComponent(UserNotifications).props('userId')).toBe('user-1')
    expect(wrapper.find('.user-studies-table').exists()).toBe(false)
    await selectTab('tests')
    expect(wrapper.findComponent(UserNotifications).exists()).toBe(false)
  })

  it('opens study raw data in its tab and can return to user raw data', async () => {
    mountView()
    await flushPromises()
    getDocFromServer.mockResolvedValue(snapshot({ original: 'study data' }))

    await wrapper.find('[data-row="owned"] [aria-label="View raw data"]').trigger('click')
    await flushPromises()

    expect(route.query.tab).toBe('raw')
    expect(getDocFromServer).toHaveBeenLastCalledWith('tests/owned')
    expect(wrapper.find('.raw-data-content').text()).toContain('"original": "study data"')
    const back = wrapper.findAllComponents({ name: 'VBtn' }).find((button) => button.text() === 'View user raw data')
    back.vm.$emit('click')
    await flushPromises()
    expect(getDocFromServer).toHaveBeenLastCalledWith('users/user-1')
  })

  it('surfaces incomplete participant loading instead of silently omitting records', async () => {
    getDocsFromServer.mockImplementation(async (path) => {
      if (path === 'tests') return querySnapshot(studies)
      throw new Error('permission-denied')
    })
    mountView()
    await flushPromises()

    expect(wrapper.text()).toContain(en.superAdminDashboard.userDetailsError)
    expect(wrapper.text()).toContain('permission-denied')
  })

  it('clears the previous user and ignores their delayed response on a route change', async () => {
    let resolveOld
    getDocFromServer
      .mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve }))
      .mockResolvedValueOnce(snapshot({ username: 'Another user' }))
    mountView()
    await wrapper.setProps({ userId: 'user-2' })
    await flushPromises()
    resolveOld(snapshot(profile))
    await flushPromises()

    expect(wrapper.text()).toContain('Another user')
    expect(wrapper.text()).not.toContain('Selected user')
    expect(getDocFromServer).toHaveBeenCalledWith('users/user-2')
  })
})
