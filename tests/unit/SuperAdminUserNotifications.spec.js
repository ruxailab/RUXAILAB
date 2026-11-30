import { flushPromises, shallowMount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { collection, getDocsFromServer } from 'firebase/firestore'
import UserNotifications from '@/features/super/UserNotifications.vue'
import { formatDateTime } from '@/shared/utils/dateUtils'
import en from '@/app/plugins/locales/en.json'
import es from '@/app/plugins/locales/es.json'

jest.mock('@/app/plugins/firebase', () => ({ db: {} }))
jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  getDocsFromServer: jest.fn(),
}))

const querySnapshot = (records) => ({
  docs: records.map((record) => ({ id: record.id, data: () => record })),
})

describe('Superadmin user notifications', () => {
  let wrapper
  let i18n

  beforeEach(() => {
    collection.mockImplementation((db, ...segments) => segments.join('/'))
    getDocsFromServer.mockResolvedValue(querySnapshot([]))
  })
  afterEach(() => wrapper?.unmount())

  const mountView = () => {
    i18n = createI18n({ legacy: false, locale: 'en', messages: { en, es } })
    wrapper = shallowMount(UserNotifications, {
      props: { userId: 'user-1' },
      global: {
        plugins: [i18n],
        renderStubDefaultSlot: true,
        stubs: {
          VChip: true,
          VTextField: true,
          VAlert: true,
          VDataTable: {
            props: ['items', 'headers', 'search', 'sortBy', 'loading'],
            template: `
              <div>
                <slot v-if="!items.length && !loading" name="no-data" />
                <div v-for="item in items" :key="item.id" :data-row="item.id">
                  <slot name="item.title" :item="item" />
                  <slot name="item.type" :item="item" />
                  <slot name="item.createdTimestamp" :item="item" />
                  <slot name="item.read" :item="item" />
                  <slot name="item.readAt" :item="item" />
                </div>
              </div>`,
          },
        },
      },
    })
  }

  it('reacts to locale changes for both created and read timestamps', async () => {
    const createdDate = 1735689600000
    const readAt = createdDate + 86400000
    getDocsFromServer.mockResolvedValue(querySnapshot([
      { id: 'read', read: true, createdDate, readAt },
    ]))
    mountView()
    await flushPromises()
    expect(wrapper.find('[data-row="read"]').text()).toContain(formatDateTime(createdDate, 'en'))

    i18n.global.locale.value = 'es'
    await flushPromises()

    const text = wrapper.find('[data-row="read"]').text()
    expect(text).toContain(formatDateTime(createdDate, 'es'))
    expect(text).toContain(formatDateTime(readAt, 'es'))
    expect(text).not.toContain(formatDateTime(createdDate, 'en'))
  })

  it('shows received notification details and read counts without changing read state', async () => {
    const readAt = 1735689600000
    const records = [
      {
        id: 'read', title: 'Study invitation', description: 'You were invited.',
        type: 'Collaboration', author: 'Study owner', read: true,
        readAt, createdDate: { toMillis: () => readAt - 1000 },
      },
      {
        id: 'unread', title: 'Session reminder', description: 'Starts soon',
        type: 'Session', read: false, createdDate: readAt,
      },
    ]
    getDocsFromServer.mockResolvedValue(querySnapshot(records))
    mountView()
    await flushPromises()

    expect(getDocsFromServer).toHaveBeenCalledWith('users/user-1/notifications')
    expect(wrapper.text()).toContain('Study invitation')
    expect(wrapper.text()).toContain('You were invited.')
    expect(wrapper.text()).toContain('Collaboration')
    expect(wrapper.text()).toContain('Unread: 1')
    expect(wrapper.text()).toContain('Read: 1')
    expect(wrapper.find('[data-row="read"]').text()).toContain(formatDateTime(readAt, 'en'))
    expect(wrapper.find('[data-row="unread"]').text()).toContain('Unread')
    expect(records[1].read).toBe(false)
    const items = wrapper.findComponent('.user-notifications-table').props('items')
    expect(items[0]).toMatchObject({ author: 'Study owner', createdTimestamp: readAt - 1000 })
  })

  it('shows an empty state for a user with no notifications', async () => {
    mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('No notifications yet')
    expect(wrapper.text()).toContain('Unread: 0')
  })

  it('shows a loading failure rather than an empty success state', async () => {
    getDocsFromServer.mockRejectedValue(new Error('permission-denied'))
    mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('Notifications could not be loaded.')
    expect(wrapper.text()).toContain('permission-denied')
    expect(wrapper.find('.user-notifications-table').exists()).toBe(false)
  })

  it('clears notifications when the selected user changes and ignores stale responses', async () => {
    let resolveOld
    getDocsFromServer
      .mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve }))
      .mockResolvedValueOnce(querySnapshot([{ id: 'new', title: 'New user notification' }]))
    mountView()
    await wrapper.setProps({ userId: 'user-2' })
    await flushPromises()
    resolveOld(querySnapshot([{ id: 'old', title: 'Old user notification' }]))
    await flushPromises()

    expect(getDocsFromServer).toHaveBeenCalledWith('users/user-2/notifications')
    expect(wrapper.text()).toContain('New user notification')
    expect(wrapper.text()).not.toContain('Old user notification')
  })
})
