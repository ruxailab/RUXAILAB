import { flushPromises, shallowMount } from '@vue/test-utils'
import { reactive, watch } from 'vue'
import { createI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { collection, collectionGroup, doc, getDocFromServer, getDocsFromServer, or, query, where } from 'firebase/firestore'
import UserDetailView from '@/features/super/UserDetailView.vue'
import en from '@/app/plugins/locales/en.json'
import UserNotifications from '@/features/super/UserNotifications.vue'
import ListComponent from '@/shared/components/tables/ListComponent.vue'
import { getStudyStorageSize } from '@/shared/services/studyStorageService'

jest.mock('vue-router', () => ({ useRoute: jest.fn(), useRouter: jest.fn() }))
jest.mock('@/store', () => ({ getters: { loading: false, 'Language/lang': 'en' } }))
jest.mock('@/app/plugins/firebase', () => ({ db: {} }))
jest.mock('@/shared/services/studyStorageService', () => ({
  getStudyStorageSize: jest.fn(),
}))
jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  collectionGroup: jest.fn(),
  doc: jest.fn(),
  getDocFromServer: jest.fn(),
  getDocsFromServer: jest.fn(),
  or: jest.fn(),
  query: jest.fn(),
  where: jest.fn(),
}))

const profile = {
  username: 'Selected user',
  email: 'user@example.com',
  storageUsageMB: 2048,
  myTests: { staff: {}, missingTest: { testTitle: 'Deleted test' } },
  myAnswers: { history: {}, staff: {}, missingResult: { testTitle: 'Deleted result' } },
}
const studies = [
  { id: 'owned', testTitle: 'Owned study', testType: 'HEURISTIC', testAdmin: { userDocId: 'user-1' }, creationDate: { toDate: () => new Date(2026, 10, 2, 12) } },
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
  docs: records.map((record) => ({ id: record.id, ref: { path: record.path }, data: () => record })),
})
const participantRows = [
  { path: 'tests/pending/participants/invite', email: 'user@example.com', status: 'pending' },
  { path: 'tests/accepted/participants/accepted', userDocId: 'user-1', acceptedDate: 123 },
  { path: 'tests/unrelated/participants/another-user', userDocId: 'user-2', email: 'user@example.com' },
  { path: 'other/ignored/participants/unrelated', userDocId: 'user-1' },
]

describe('Superadmin user detail page', () => {
  let route
  let router
  let wrapper

  beforeEach(() => {
    route = reactive({ query: {} })
    router = {
      replace: jest.fn(({ query }) => { route.query = query }),
      push: jest.fn(),
    }
    useRoute.mockReturnValue(route)
    useRouter.mockReturnValue(router)
    doc.mockImplementation((db, ...segments) => segments.join('/'))
    collection.mockImplementation((db, ...segments) => segments.join('/'))
    collectionGroup.mockImplementation((db, group) => ({ group }))
    where.mockImplementation((field, operator, value) => ({ field, operator, value }))
    or.mockImplementation((...filters) => ({ or: filters }))
    query.mockImplementation((source, filter) => ({ source, filter }))
    getDocFromServer.mockResolvedValue(snapshot(profile))
    getStudyStorageSize.mockResolvedValue(0)
    getDocsFromServer.mockImplementation(async (path) => {
      if (path === 'tests') return querySnapshot(studies)
      if (path?.source?.group === 'participants') return querySnapshot(participantRows)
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
          ListComponent: false,
          VMain: true,
          VContainer: true,
          VBtn: {
            name: 'VBtn',
            props: ['to', 'disabled'],
            emits: ['click'],
            template: '<button :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>',
          },
          VChip: true,
          VAlert: {
            name: 'VAlert',
            template: '<div><slot /><slot name="append" /></div>',
          },
          VProgressLinear: true,
          VProgressCircular: true,
          VCard: true,
          VTabs: { name: 'VTabs', props: ['modelValue'], emits: ['update:modelValue'], template: '<div><slot /></div>' },
          VTab: true,
          VDivider: true,
          VTextField: true,
          VIcon: true,
          VDataTable: {
            name: 'VDataTable',
            props: ['items', 'headers', 'search', 'loading', 'sortBy'],
            emits: ['update:currentItems', 'update:sortBy'],
            setup(props, { emit }) {
              watch(() => props.items, (items) => {
                emit('update:currentItems', items.slice(0, 8).map((raw) => ({ raw })))
              }, { immediate: true })
            },
            template: `
              <div>
                <div v-for="item in items" :key="item.id" :data-row="item.id">
                  <template v-for="header in headers" :key="header.key">
                    <slot :name="'item.' + header.key" :item="item">{{ item[header.key] }}</slot>
                  </template>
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

  it('uses one filtered participant query regardless of the total study count', async () => {
    getDocsFromServer.mockImplementation(async (path) => path === 'tests'
      ? querySnapshot([...studies, ...Array.from({ length: 200 }, (_, id) => ({ id: `unrelated-${id}` }))])
      : querySnapshot(participantRows))
    mountView()
    await flushPromises()

    expect(getDocsFromServer).toHaveBeenCalledTimes(2)
    expect(getDocsFromServer).toHaveBeenCalledWith({
      source: { group: 'participants' },
      filter: { or: [
        { field: 'userDocId', operator: '==', value: 'user-1' },
        { field: 'email', operator: 'in', value: ['user@example.com'] },
      ] },
    })
    await selectTab('results')
    expect(listedStudies().map((study) => study.id)).not.toContain('unrelated')
  })

  it('uses the dashboard table with its date column and study storage cells', async () => {
    mountView()
    await flushPromises()

    expect(wrapper.findComponent(ListComponent).props('type')).toBe('myTests')
    const table = wrapper.findComponent({ name: 'VDataTable' })
    expect(table.props('headers').map(({ key }) => key)).toEqual([
      'type', 'name', 'tags', 'owner', 'participants', 'creationDate',
      'storageSize', 'associations', 'actions',
    ])
    expect(wrapper.find('[data-row="owned"]').text()).toContain('November 2, 2026')
    expect(getStudyStorageSize).toHaveBeenCalledWith('owned')
    expect(getStudyStorageSize).not.toHaveBeenCalledWith('missingTest')
    expect(wrapper.find('[data-row="owned"]').text()).toContain('0 B')
    expect(wrapper.find('[data-row="missingTest"]').text()).toContain(en.superAdminDashboard.unavailableStudy)
  })

  it('loads sizes across every page and sorts by numeric bytes rather than formatted units', async () => {
    const manyStudies = Array.from({ length: 12 }, (_, index) => ({
      id: `study-${index}`,
      testTitle: `Study ${index}`,
      testType: 'HEURISTIC',
      testAdmin: { userDocId: 'user-1' },
    }))
    const sizes = {
      'study-0': 0,
      'study-1': 1024 ** 3,
      'study-2': 900 * 1024 ** 2,
      'study-10': 2 * 1024 ** 3,
    }
    getDocFromServer.mockResolvedValue(snapshot({ ...profile, myTests: {}, myAnswers: {} }))
    getDocsFromServer.mockImplementation(async (path) => querySnapshot(path === 'tests' ? manyStudies : []))
    getStudyStorageSize.mockImplementation(async (id) => {
      if (id === 'study-11') throw new Error('storage/unauthorized')
      return sizes[id] ?? 1024
    })
    mountView()
    await flushPromises()
    expect(getStudyStorageSize).toHaveBeenCalledTimes(8)
    expect(getStudyStorageSize).not.toHaveBeenCalledWith('study-10')

    const table = wrapper.findComponent({ name: 'VDataTable' })
    table.vm.$emit('update:sortBy', [{ key: 'storageSize', order: 'desc' }])
    await flushPromises()
    expect(getStudyStorageSize).toHaveBeenCalledTimes(12)
    expect(table.props('loading')).toBe(false)
    const header = table.props('headers').find(({ key }) => key === 'storageSize')
    expect(header.sortable).toBe(true)
    expect(header.value(manyStudies[10])).toBe(2 * 1024 ** 3)
    const descending = [...listedStudies()].sort((a, b) => header.sortRaw(b, a))
    expect(descending.slice(0, 3).map(({ id }) => id)).toEqual([
      'study-10', 'study-1', 'study-2',
    ])
    expect(descending.at(-1).id).toBe('study-11')
    table.vm.$emit('update:sortBy', [{ key: 'storageSize', order: 'asc' }])
    await flushPromises()
    const ascending = [...listedStudies()].sort(header.sortRaw)
    expect(ascending[0].id).toBe('study-0')
    expect(ascending.at(-2).id).toBe('study-10')
    expect(ascending.at(-1).id).toBe('study-11')
    expect(getStudyStorageSize).toHaveBeenCalledTimes(12)
  })

  it('surfaces storage read errors and allows retrying without reporting a false zero', async () => {
    getStudyStorageSize.mockImplementation(async (id) => {
      if (id === 'owned') throw new Error('storage/unauthorized')
      return 0
    })
    mountView()
    await flushPromises()
    const row = wrapper.find('[data-row="owned"]')
    expect(row.text()).toContain(en.storage.unknownSize)
    expect(row.text()).not.toContain('0 B')
    expect(row.find('.text-error').attributes('title')).toBe('storage/unauthorized')
    getStudyStorageSize.mockResolvedValue(1024)
    await row.find(`[aria-label="${en.superAdminDashboard.refresh}"]`).trigger('click')
    await flushPromises()
    expect(row.text()).toContain('1 KB')
    expect(row.find('.text-error').exists()).toBe(false)
  })

  it('ignores a previous user storage response after changing the selected user', async () => {
    let resolveOld
    getStudyStorageSize
      .mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve }))
      .mockResolvedValue(2048)
    mountView()
    await flushPromises()
    getDocFromServer.mockResolvedValue(snapshot({
      username: 'Another user', myTests: { owned: {} },
    }))
    await wrapper.setProps({ userId: 'user-2' })
    await flushPromises()
    expect(wrapper.find('[data-row="owned"]').text()).toContain('2 KB')
    resolveOld(1024 ** 3)
    await flushPromises()
    expect(wrapper.find('[data-row="owned"]').text()).toContain('2 KB')
  })

  it('keeps title and method search working and tolerates clearing it', async () => {
    mountView()
    await flushPromises()
    const field = wrapper.findComponent({ name: 'VTextField' })

    field.vm.$emit('update:modelValue', ' owned STUDY ')
    await flushPromises()
    expect(listedStudies().map(({ id }) => id)).toEqual(['owned'])
    field.vm.$emit('update:modelValue', 'moderated')
    await flushPromises()
    expect(listedStudies().map(({ id }) => id)).toEqual(['staff'])
    field.vm.$emit('update:modelValue', null)
    await flushPromises()
    expect(listedStudies()).toHaveLength(4)
  })

  it('opens the appropriate study view from shared table row clicks', async () => {
    mountView()
    await flushPromises()
    const list = wrapper.findComponent(ListComponent)
    list.vm.$emit('clicked', listedStudies().find(({ id }) => id === 'owned'))
    expect(router.push).toHaveBeenLastCalledWith({
      name: 'HeuristicManagerView', params: { id: 'owned' },
    })
    router.push.mockClear()
    list.vm.$emit('clicked', listedStudies().find(({ id }) => id === 'missingTest'))
    expect(router.push).not.toHaveBeenCalled()
    await selectTab('results')
    list.vm.$emit('clicked', listedStudies().find(({ id }) => id === 'history'))
    expect(router.push).toHaveBeenLastCalledWith({
      name: 'HeuristicAnswerView', params: { id: 'history' },
    })
  })

  it('classifies participant-only roles as results without treating accepted cooperators as participants', async () => {
    getDocFromServer.mockResolvedValue(snapshot({
      ...profile,
      myTests: { ...profile.myTests, legacyStaff: {} },
      myAnswers: { ...profile.myAnswers, focus: {}, userParticipant: {} },
    }))
    const roleStudies = [
      { id: 'focus', testType: 'FOCUS_GROUP', studyRoleMap: { 'user-1': 1 } },
      { id: 'userParticipant', testType: 'USER', studyRoleMap: { 'user-1': 5 } },
      { id: 'heuristicParticipant', testType: 'HEURISTIC', studyRoleMap: { 'user-1': 1 } },
      { id: 'cardParticipant', testType: 'CARD_SORTING', studyRoleMap: { 'user-1': 1 } },
      { id: 'legacyStaff', testType: 'HEURISTIC', studyRoleMap: { 'user-1': 1 } },
      {
        id: 'cooperator', testType: 'FOCUS_GROUP', studyRoleMap: { 'user-1': 1 },
        cooperators: [{ userDocId: 'user-1', accepted: true }],
      },
    ]
    getDocsFromServer.mockImplementation(async (path) =>
      querySnapshot(path === 'tests' ? roleStudies : []))
    mountView()
    await flushPromises()

    expect(listedStudies().map((study) => study.id)).toContain('cooperator')
    expect(listedStudies().map((study) => study.id)).toContain('legacyStaff')
    expect(listedStudies().map((study) => study.id)).not.toContain('focus')
    await selectTab('results')
    const ids = listedStudies().map((study) => study.id)
    expect(ids).toEqual(expect.arrayContaining(['focus', 'userParticipant', 'heuristicParticipant', 'cardParticipant']))
    expect(ids).not.toContain('cooperator')
    expect(ids).not.toContain('legacyStaff')
    expect(listedStudies().find((study) => study.id === 'focus').associations).toContain('participant')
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
    getDocsFromServer.mockImplementation(async (path) => querySnapshot(
      path === 'tests' ? studies : participantRows,
    ))
    await wrapper.findComponent({ name: 'VAlert' }).find('button').trigger('click')
    await flushPromises()
    expect(wrapper.findComponent({ name: 'VAlert' }).exists()).toBe(false)
    await selectTab('results')
    expect(listedStudies().map(({ id }) => id)).toContain('accepted')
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
