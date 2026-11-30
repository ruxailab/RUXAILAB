import { flushPromises, shallowMount } from '@vue/test-utils'
import SuperAdminView from '@/features/super/SuperAdminView.vue'
import { doc, getDocFromServer } from 'firebase/firestore'
import { useRouter } from 'vue-router'

jest.mock('vuex', () => ({ useStore: jest.fn() }))
jest.mock('vue-router', () => ({ useRouter: jest.fn() }))
jest.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key) => key, locale: { value: 'en' } }),
}))
jest.mock('@/shared/components/Snackbar', () => ({
  template: '<div />',
}))
jest.mock('@/app/plugins/firebase', () => ({ db: {} }))
jest.mock('firebase/firestore', () => ({
  doc: jest.fn(),
  getDocFromServer: jest.fn(),
}))

import { useStore } from 'vuex'

const mockRouter = { push: jest.fn() }

const mountView = () => {
  useRouter.mockReturnValue(mockRouter)
  doc.mockImplementation((db, collection, id) => `${collection}/${id}`)
  useStore.mockReturnValue({
    getters: {
      users: [
        { id: 'small', storageUsageMB: 10, myTests: { a: true } },
        { id: 'large', storageUsageMB: 2048, myTests: { a: true, b: true } },
        { id: 'missing' },
        { id: 'medium', storageUsageMB: 100 },
      ],
      tests: [
        { id: 'heuristic', testType: 'HEURISTIC' },
        { id: 'cards', testType: 'CARD_SORTING' },
        { id: 'unknown', testType: 'UNKNOWN' },
      ],
    },
    commit: jest.fn(),
    dispatch: jest.fn().mockResolvedValue(),
  })

  return shallowMount(SuperAdminView, {
    global: {
      mocks: { $t: (key) => key },
      renderStubDefaultSlot: true,
      stubs: {
        RawDataPanel: false,
        VAlert: true,
        VAvatar: true,
        VBtn: {
          emits: ['click'],
          template: '<button @click="$emit(\'click\')"><slot /></button>',
        },
        VCard: true,
        VCardActions: true,
        VCardText: true,
        VChip: true,
        VContainer: true,
        VDialog: true,
        VDivider: true,
        VMain: true,
        VProgressCircular: true,
        VSelect: true,
        VSpacer: true,
        VTab: true,
        VTabs: true,
        VTextField: true,
        VWindow: true,
        VWindowItem: true,
        VDataTable: {
          name: 'VDataTable',
          props: ['items', 'headers'],
          template: `
            <div>
              <div v-for="item in items" :key="item.id" :data-row="item.id">
                <slot name="item.username" :item="item" />
                <slot name="item.testTitle" :item="item" />
                <slot name="item.associations" :item="item" />
                <slot name="item.actions" :item="item" />
              </div>
            </div>
          `,
        },
        VIcon: {
          props: ['icon'],
          template: '<i :data-icon="icon" />',
        },
      },
    },
  })
}

describe('SuperAdminView tables', () => {
  it('keeps the studies table without a duplicate recent studies section', () => {
    const wrapper = mountView()

    expect(wrapper.text()).not.toContain('superAdminDashboard.recentStudies')
    expect(wrapper.findAllComponents({ name: 'VDataTable' })[1].props('items')).toHaveLength(3)
    wrapper.unmount()
  })

  it('sorts storage numerically across units, in both directions', () => {
    const wrapper = mountView()
    const table = wrapper.findAllComponents({ name: 'VDataTable' })[0]
    const { items, headers } = table.props()
    const storage = headers.find((header) => header.value === 'mediaSize')
    const ascending = [...items].sort(storage.sortRaw)
    const descending = [...items].sort((a, b) => storage.sortRaw(b, a))

    expect(ascending.map((item) => item.id)).toEqual([
      'missing', 'small', 'medium', 'large',
    ])
    expect(descending.map((item) => item.id)).toEqual([
      'large', 'medium', 'small', 'missing',
    ])
    wrapper.unmount()
  })

  it('enables sorting on both user columns', () => {
    const wrapper = mountView()
    const table = wrapper.findAllComponents({ name: 'VDataTable' })[0]
    const headers = table.props('headers')

    expect(headers.find((header) => header.value === 'studiesCount').sortable).toBe(true)
    expect(headers.find((header) => header.value === 'mediaSize').sortable).toBe(true)
    wrapper.unmount()
  })

  it('shows each study method icon and a fallback for unknown methods', () => {
    const wrapper = mountView()

    expect(wrapper.find('[data-row="heuristic"] [data-icon="mdi-clipboard-check"]').exists()).toBe(true)
    expect(wrapper.find('[data-row="cards"] [data-icon="mdi-cards"]').exists()).toBe(true)
    expect(wrapper.find('[data-row="unknown"] [data-icon="mdi-flask-outline"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it.each([
    ['small', 'users'],
    ['cards', 'tests'],
  ])('loads unmodified server data for %s', async (id, collection) => {
    const serverData = { serverOnly: 'unmodified' }
    getDocFromServer.mockResolvedValue({
      exists: () => true,
      data: () => serverData,
    })
    const wrapper = mountView()

    await wrapper.find(`[data-row="${id}"] [aria-label="superAdminDashboard.viewRawData"]`).trigger('click')
    await flushPromises()

    expect(doc).toHaveBeenCalledWith(expect.anything(), collection, id)
    expect(getDocFromServer).toHaveBeenCalledWith(`${collection}/${id}`)
    expect(wrapper.find('.raw-data-content').text()).toBe(JSON.stringify(serverData, null, 2))
    wrapper.unmount()
  })

  it('shows server errors rather than stale data', async () => {
    getDocFromServer.mockRejectedValue(new Error('permission-denied'))
    const wrapper = mountView()

    await wrapper.find('[data-row="small"] [aria-label="superAdminDashboard.viewRawData"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('superAdminDashboard.rawDataError permission-denied')
    expect(wrapper.find('.raw-data-content').exists()).toBe(false)
    wrapper.unmount()
  })

  it('reports a document deleted from the server', async () => {
    getDocFromServer.mockResolvedValue({ exists: () => false })
    const wrapper = mountView()

    await wrapper.find('[data-row="small"] [aria-label="superAdminDashboard.viewRawData"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('superAdminDashboard.rawDataNotFound')
    expect(wrapper.find('.raw-data-content').exists()).toBe(false)
    wrapper.unmount()
  })

  it('does not replace a newer document with an older response', async () => {
    let resolveOld
    getDocFromServer
      .mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve }))
      .mockResolvedValueOnce({ exists: () => true, data: () => ({ latest: true }) })
    const wrapper = mountView()

    await wrapper.find('[data-row="small"] [aria-label="superAdminDashboard.viewRawData"]').trigger('click')
    await wrapper.find('[data-row="cards"] [aria-label="superAdminDashboard.viewRawData"]').trigger('click')
    await flushPromises()
    resolveOld({ exists: () => true, data: () => ({ stale: true }) })
    await flushPromises()

    expect(wrapper.find('.raw-data-content').text()).toBe('{\n  "latest": true\n}')
    wrapper.unmount()
  })

  it('navigates to the dedicated user detail page', async () => {
    const wrapper = mountView()

    await wrapper.find('[data-row="small"] .user-detail-link').trigger('click')

    expect(mockRouter.push).toHaveBeenCalledWith({
      name: 'SuperAdminUserDetail', params: { userId: 'small' },
    })
    expect(getDocFromServer).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})
