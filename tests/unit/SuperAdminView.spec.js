import { flushPromises, shallowMount } from '@vue/test-utils'
import SuperAdminView from '@/features/super/SuperAdminView.vue'
import StudyTypeBadges from '@/shared/components/StudyTypeBadges.vue'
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
jest.mock('@/shared/utils/toast', () => ({
  showError: jest.fn(),
  showSuccess: jest.fn(),
}))
jest.mock('@/app/plugins/firebase', () => ({ db: {} }))
jest.mock('firebase/firestore', () => ({
  doc: jest.fn(),
  getDocFromServer: jest.fn(),
}))

import { useStore } from 'vuex'

const mockRouter = { push: jest.fn() }

const mountView = (users, tests) => {
  useRouter.mockReturnValue(mockRouter)
  doc.mockImplementation((db, collection, id) => `${collection}/${id}`)
  useStore.mockReturnValue({
    getters: {
      users: users || [
        { id: 'small', storageUsageMB: 10, myTests: { a: true } },
        { id: 'large', storageUsageMB: 2048, myTests: { a: true, b: true } },
        { id: 'missing' },
        { id: 'medium', storageUsageMB: 100 },
      ],
      tests: tests || [
        { id: 'heuristic', testType: 'HEURISTIC' },
        { id: 'cards', testType: 'CARD_SORTING' },
        { id: 'unknown', testType: 'UNKNOWN' },
      ],
    },
    commit: jest.fn(),
    dispatch: jest.fn((action) =>
      Promise.resolve(action === 'getStudyResponseSummaries' ? [] : undefined),
    ),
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
          template:
            '<button @click="$emit(\'click\', $event)"><slot /></button>',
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
        VSelect: {
          name: 'VSelect',
          props: ['modelValue', 'items', 'label', 'disabled'],
          emits: ['update:modelValue'],
          template: '<div />',
        },
        VSpacer: true,
        VTab: true,
        VTabs: true,
        VTextField: {
          name: 'VTextField',
          props: ['modelValue'],
          emits: ['update:modelValue'],
          template:
            '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
        },
        VTooltip: {
          template: '<span><slot name="activator" :props="{}" /></span>',
        },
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
                <slot name="item.lastResponseTimestamp" :item="item" />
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
  it.each([
    'qa.member+tag@example.test',
    '  QA.MEMBER+TAG@EXAMPLE.TEST  ',
    'member+tag@',
  ])(
    'finds a user by email even when their displayed name is different: %s',
    async (search) => {
      const wrapper = mountView([
        {
          id: 'matching',
          username: 'Research account',
          email: 'qa.member+tag@example.test',
        },
        {
          id: 'other',
          username: 'Another account',
          email: 'other@another.test',
        },
        { id: 'no-email', username: 'No email' },
      ])
      await wrapper
        .findAllComponents({ name: 'VTextField' })[0]
        .vm.$emit('update:modelValue', search)

      expect(wrapper.find('[data-row="matching"]').exists()).toBe(true)
      expect(wrapper.find('[data-row="other"]').exists()).toBe(false)
      expect(wrapper.find('[data-row="no-email"]').exists()).toBe(false)
      wrapper.unmount()
    },
  )

  it('still searches by name and restores all users when the search is cleared', async () => {
    const wrapper = mountView([
      {
        id: 'matching',
        username: 'Research account',
        email: 'member@example.test',
      },
      { id: 'other', username: 'Another account' },
    ])
    const input = wrapper.findAllComponents({ name: 'VTextField' })[0]
    input.vm.$emit('update:modelValue', 'RESEARCH')
    await flushPromises()
    expect(wrapper.find('[data-row="matching"]').exists()).toBe(true)
    expect(wrapper.find('[data-row="other"]').exists()).toBe(false)

    input.vm.$emit('update:modelValue', null)
    await flushPromises()
    expect(wrapper.find('[data-row="matching"]').exists()).toBe(true)
    expect(wrapper.find('[data-row="other"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('ignores a stale study detail result without clearing the current loading state', async () => {
    const wrapper = mountView()
    const store = useStore.mock.results[useStore.mock.results.length - 1].value
    let resolveOld
    let resolveCurrent
    store.dispatch.mockImplementation((action) => {
      if (action !== 'getStudyAdminDetails') return Promise.resolve()
      return new Promise((resolve) => {
        if (!resolveOld) resolveOld = resolve
        else resolveCurrent = resolve
      })
    })

    await wrapper
      .find(
        '[data-row="heuristic"] [aria-label="superAdminDashboard.studyDetails"]',
      )
      .trigger('click')
    await wrapper
      .find(
        '[data-row="cards"] [aria-label="superAdminDashboard.studyDetails"]',
      )
      .trigger('click')
    resolveOld({ participants: [], responseCount: 111 })
    await flushPromises()

    expect(wrapper.find('.details-loading').exists()).toBe(true)
    expect(wrapper.find('.study-detail-metrics').exists()).toBe(false)
    resolveCurrent({
      participants: [],
      responseCount: 222,
      answerDocumentExists: true,
    })
    await flushPromises()

    expect(wrapper.find('.details-loading').exists()).toBe(false)
    expect(wrapper.find('.study-detail-metrics').text()).toContain('222')
    expect(wrapper.find('.study-detail-metrics').text()).not.toContain('111')
    wrapper.unmount()
  })

  it('ignores errors from a closed study detail request', async () => {
    const wrapper = mountView()
    const store = useStore.mock.results[useStore.mock.results.length - 1].value
    let rejectOld
    store.dispatch.mockImplementation((action) =>
      action === 'getStudyAdminDetails'
        ? new Promise((resolve, reject) => {
            rejectOld = reject
          })
        : Promise.resolve(),
    )
    await wrapper
      .find(
        '[data-row="heuristic"] [aria-label="superAdminDashboard.studyDetails"]',
      )
      .trigger('click')
    const close = wrapper
      .findAll('button')
      .find(
        (button) =>
          button.text() === 'common.close' &&
          button.element
            .closest('v-dialog-stub')
            ?.querySelector('.details-loading'),
      )
    await close.trigger('click')
    rejectOld(new Error('stale failure'))
    await flushPromises()

    expect(wrapper.text()).not.toContain('stale failure')
    expect(wrapper.find('.details-loading').exists()).toBe(false)
    wrapper.unmount()
  })

  it('shows only global user types 0 and 1 in the metrics and distribution', () => {
    const wrapper = mountView([
      { id: 'superadmin', accessLevel: 0 },
      { id: 'regular', accessLevel: 1 },
      { id: 'regular-string', accessLevel: '1' },
    ])
    const rows = wrapper.findAll('.distribution-row')

    expect(rows.map((row) => row.find('.distribution-name').text())).toEqual([
      'superAdminDashboard.type1',
      'superAdminDashboard.type0',
    ])
    expect(rows.map((row) => row.find('.distribution-total').text())).toEqual([
      '2',
      '1',
    ])
    expect(
      wrapper.findAll('.metric-label').map((label) => label.text()),
    ).toEqual(
      expect.arrayContaining([
        'superAdminDashboard.type0',
        'superAdminDashboard.type1',
      ]),
    )
    expect(wrapper.text()).not.toContain('superAdminDashboard.type2')
    wrapper.unmount()
  })

  it('reports invalid global types separately instead of treating them as valid roles', () => {
    const wrapper = mountView([
      { id: 'superadmin', accessLevel: 0 },
      { id: 'regular', accessLevel: 1 },
      { id: 'invalid', accessLevel: 2 },
      { id: 'unset' },
    ])
    const rows = wrapper.findAll('.distribution-row')

    expect(rows.map((row) => row.find('.distribution-name').text())).toEqual([
      'superAdminDashboard.type1',
      'superAdminDashboard.type0',
      'superAdminDashboard.otherTypes',
    ])
    expect(rows.map((row) => row.find('.distribution-total').text())).toEqual([
      '1',
      '1',
      '2',
    ])
    expect(wrapper.text()).not.toContain('superAdminDashboard.type2')
    wrapper.unmount()
  })

  it('shows up to five studies with responses, ordered by response activity', async () => {
    const studies = [
      { id: 'heuristic', testType: 'HEURISTIC' },
      { id: 'cards', testType: 'CARD_SORTING' },
      { id: 'unknown', testType: 'UNKNOWN' },
      { id: 'fourth', testType: 'USER' },
      { id: 'fifth', testType: 'FOCUS_GROUP' },
      { id: 'sixth', testType: 'HEURISTIC' },
      { id: 'no-responses', testType: 'HEURISTIC' },
    ]
    const wrapper = mountView(undefined, studies)
    const store = useStore.mock.results[useStore.mock.results.length - 1].value
    store.dispatch.mockImplementation((action) => {
      if (action !== 'getStudyResponseSummaries') return Promise.resolve()
      return Promise.resolve([
        {
          studyId: 'heuristic',
          responseCount: 2,
          latestResponseTimestamp: 100,
        },
        { studyId: 'cards', responseCount: 4, latestResponseTimestamp: 500 },
        { studyId: 'unknown', responseCount: 1, latestResponseTimestamp: 300 },
        { studyId: 'fourth', responseCount: 1, latestResponseTimestamp: 200 },
        { studyId: 'fifth', responseCount: 1, latestResponseTimestamp: 150 },
        { studyId: 'sixth', responseCount: 1, latestResponseTimestamp: 50 },
        {
          studyId: 'no-responses',
          responseCount: 0,
          latestResponseTimestamp: 900,
        },
      ])
    })
    await wrapper.vm.$nextTick()
    await flushPromises()

    expect(store.dispatch).toHaveBeenCalledWith(
      'getStudyResponseSummaries',
      studies,
    )
    expect(
      wrapper.findAllComponents({ name: 'VDataTable' })[1].props('items'),
    ).toHaveLength(7)
    expect(
      wrapper
        .findAll('.recent-response-item')
        .map((row) => row.attributes('data-study-id')),
    ).toEqual(['cards', 'unknown', 'fourth', 'fifth', 'heuristic'])
    wrapper.unmount()
  })

  it('reveals five more studies at a time until none remain', async () => {
    const studies = Array.from({ length: 12 }, (_, index) => ({
      id: `study-${index}`,
      testType: 'USER',
    }))
    const wrapper = mountView(undefined, studies)
    const store = useStore.mock.results[useStore.mock.results.length - 1].value
    store.dispatch.mockImplementation((action) => {
      if (action !== 'getStudyResponseSummaries') return Promise.resolve()
      return Promise.resolve(
        studies.map((study, index) => ({
          studyId: study.id,
          responseCount: 1,
          latestResponseTimestamp: 1700000000000 - index * 1000,
          responseTimestamps: [1700000000000 - index * 1000],
        })),
      )
    })
    await flushPromises()

    expect(wrapper.findAll('.recent-response-item')).toHaveLength(5)
    const firstDetails = wrapper.find('[data-study-id="study-0"] details')
    await firstDetails.find('summary').trigger('click')
    await wrapper.find('.recent-responses-more').trigger('click')
    expect(wrapper.findAll('.recent-response-item')).toHaveLength(10)
    expect(firstDetails.attributes('open')).toBeDefined()
    await wrapper.find('.recent-responses-more').trigger('click')
    expect(
      wrapper
        .findAll('.recent-response-item')
        .map((item) => item.attributes('data-study-id')),
    ).toEqual(studies.map((study) => study.id))
    expect(wrapper.find('.recent-responses-more').exists()).toBe(false)
    wrapper.unmount()
  })

  it('places recent responses below the analytics cards outside the tabs', () => {
    const wrapper = mountView()
    const metrics = wrapper.find('.metrics-grid').element
    const analytics = wrapper.find('.analytics-grid').element
    const recentResponses = wrapper.find('.recent-responses').element

    expect(metrics.nextElementSibling).toBe(analytics)
    expect(analytics.nextElementSibling).toBe(recentResponses)
    expect(recentResponses.nextElementSibling).toBe(
      wrapper.find('.management-section').element,
    )
    expect(recentResponses.closest('.management-section')).toBeNull()
    wrapper.unmount()
  })

  it('shows the creator and distinct type and subtype labels in recent studies', async () => {
    const studies = [
      {
        id: 'moderated',
        testType: 'USER',
        subType: 'USER_MODERATED',
        testAdmin: { email: 'creator@example.test' },
      },
      { id: 'unknown', testType: 'UNKNOWN', subType: 'CUSTOM' },
      { id: 'missing' },
    ]
    const wrapper = mountView(undefined, studies)
    const store = useStore.mock.results[useStore.mock.results.length - 1].value
    store.dispatch.mockImplementation((action) => {
      if (action !== 'getStudyResponseSummaries') return Promise.resolve()
      return Promise.resolve(
        studies.map((study, index) => ({
          studyId: study.id,
          responseCount: 1,
          latestResponseTimestamp: 1700000000000 - index * 1000,
          responseTimestamps: [1700000000000 - index * 1000],
        })),
      )
    })
    await flushPromises()

    const moderated = wrapper.find('[data-study-id="moderated"]')
    expect(moderated.find('.recent-response-owner').text()).toContain(
      'creator@example.test',
    )
    const badges = moderated.findComponent(StudyTypeBadges)
    expect(badges.props('test')).toMatchObject(studies[0])
    expect(badges.props('compact')).toBe(true)
    expect(badges.props('showTypeAndSubtype')).toBe(true)
    expect(
      badges.element.parentElement.classList.contains('recent-response-title'),
    ).toBe(true)
    const unknown = wrapper.find('[data-study-id="unknown"]')
    expect(unknown.find('.recent-response-owner').text()).toContain(
      'superAdminDashboard.noOwner',
    )
    wrapper.unmount()
  })

  it('expands response dates independently for each study', async () => {
    const wrapper = mountView()
    const store = useStore.mock.results[useStore.mock.results.length - 1].value
    store.dispatch.mockImplementation((action) => {
      if (action !== 'getStudyResponseSummaries') return Promise.resolve()
      return Promise.resolve([
        {
          studyId: 'heuristic',
          responseCount: 7,
          latestResponseTimestamp: 1700000000000,
          responseTimestamps: [
            1700000000000,
            1699000000000,
            1698000000000,
            1697000000000,
            1696000000000,
            1695000000000,
            null,
          ],
        },
        {
          studyId: 'cards',
          responseCount: 1,
          latestResponseTimestamp: 1690000000000,
          responseTimestamps: [1690000000000],
        },
      ])
    })

    await flushPromises()

    expect(wrapper.find('.recent-responses-more').exists()).toBe(false)
    const first = wrapper.find('[data-study-id="heuristic"] details')
    const second = wrapper.find('[data-study-id="cards"] details')
    expect(first.attributes('open')).toBeUndefined()
    await first.find('summary').trigger('click')
    expect(first.attributes('open')).toBeDefined()
    expect(second.attributes('open')).toBeUndefined()
    const dates = first.findAll('li')
    expect(dates).toHaveLength(7)
    expect(dates[0].text()).toBe(
      new Date(1700000000000).toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    )
    expect(dates[6].text()).toBe('superAdminDashboard.responseDateUnavailable')
    await first.find('summary').trigger('click')
    expect(first.attributes('open')).toBeUndefined()
    wrapper.unmount()
  })

  it('filters studies by last response period and exposes a sortable date column', async () => {
    const now = 1700000000000
    const day = 24 * 60 * 60 * 1000
    const clock = jest.spyOn(Date, 'now').mockReturnValue(now)
    const studies = [
      'recent',
      'month',
      'quarter',
      'older',
      'undated',
      'empty',
      'future',
    ].map((id) => ({ id, testType: 'USER', status: 'active', updateDate: now }))
    const wrapper = mountView(undefined, studies)
    const store = useStore.mock.results[useStore.mock.results.length - 1].value
    store.dispatch.mockImplementation((action) => {
      if (action !== 'getStudyResponseSummaries') return Promise.resolve()
      return Promise.resolve([
        {
          studyId: 'recent',
          responseCount: 1,
          latestResponseTimestamp: now - 7 * day,
        },
        {
          studyId: 'month',
          responseCount: 1,
          latestResponseTimestamp: now - 8 * day,
        },
        {
          studyId: 'quarter',
          responseCount: 1,
          latestResponseTimestamp: now - 31 * day,
        },
        {
          studyId: 'older',
          responseCount: 1,
          latestResponseTimestamp: now - 91 * day,
        },
        { studyId: 'undated', responseCount: 1, latestResponseTimestamp: null },
        { studyId: 'empty', responseCount: 0, latestResponseTimestamp: null },
        {
          studyId: 'future',
          responseCount: 1,
          latestResponseTimestamp: now + day,
        },
      ])
    })
    await flushPromises()

    const table = wrapper.findAllComponents({ name: 'VDataTable' })[1]
    const filter = wrapper
      .findAllComponents({ name: 'VSelect' })
      .find(
        (select) =>
          select.props('label') === 'superAdminDashboard.filterLastResponse',
      )
    expect(
      table
        .props('headers')
        .find((header) => header.value === 'lastResponseTimestamp').sortable,
    ).toBe(true)
    expect(
      table.props('items').find((item) => item.id === 'undated')
        .lastResponseDate,
    ).toBeNull()
    expect(wrapper.find('[data-row="undated"] .date-value').text()).toBe('—')
    await wrapper.find('.recent-responses-more').trigger('click')
    expect(
      wrapper.find('[data-study-id="undated"] .recent-response-date').text(),
    ).toBe('—')
    expect(
      table.props('items').find((item) => item.id === 'recent')
        .lastResponseTimestamp,
    ).toBe(now - 7 * day)

    for (const [period, expected] of [
      [7, ['recent']],
      [30, ['recent', 'month']],
      [90, ['recent', 'month', 'quarter']],
      ['all', studies.map((study) => study.id)],
    ]) {
      filter.vm.$emit('update:modelValue', period)
      await wrapper.vm.$nextTick()
      expect(table.props('items').map((item) => item.id)).toEqual(expected)
    }

    clock.mockRestore()
    wrapper.unmount()
  })

  it('shows all recorded response dates from a study table action', async () => {
    const wrapper = mountView()
    const store = useStore.mock.results[useStore.mock.results.length - 1].value
    store.dispatch.mockImplementation((action) => {
      if (action !== 'getStudyResponseSummaries') return Promise.resolve()
      return Promise.resolve([
        {
          studyId: 'heuristic',
          responseCount: 2,
          latestResponseTimestamp: 1700000000000,
          responseTimestamps: [1700000000000, null],
        },
        {
          studyId: 'cards',
          responseCount: 0,
          latestResponseTimestamp: null,
          responseTimestamps: [],
        },
      ])
    })
    await flushPromises()
    const action = wrapper.find(
      '[data-row="heuristic"] [aria-label="superAdminDashboard.viewResponseDates"]',
    )
    await action.trigger('click')

    const dates = wrapper.findAll('.response-dates-list li')
    expect(dates).toHaveLength(2)
    expect(dates[0].text()).toBe(
      new Date(1700000000000).toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    )
    expect(dates[1].text()).toBe('superAdminDashboard.responseDateUnavailable')
    expect(
      wrapper
        .find(
          '[data-row="cards"] [aria-label="superAdminDashboard.viewResponseDates"]',
        )
        .attributes('disabled'),
    ).toBeDefined()
    wrapper.unmount()
  })

  it('disables the response filter and reports failures to load summaries', async () => {
    const wrapper = mountView()
    const store = useStore.mock.results[useStore.mock.results.length - 1].value
    store.dispatch.mockImplementation((action) =>
      action === 'getStudyResponseSummaries'
        ? Promise.reject(new Error('response load failed'))
        : Promise.resolve(),
    )
    await flushPromises()

    const filter = wrapper
      .findAllComponents({ name: 'VSelect' })
      .find(
        (select) =>
          select.props('label') === 'superAdminDashboard.filterLastResponse',
      )
    expect(filter.props('disabled')).toBe(true)
    expect(wrapper.text()).toContain('response load failed')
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
      'missing',
      'small',
      'medium',
      'large',
    ])
    expect(descending.map((item) => item.id)).toEqual([
      'large',
      'medium',
      'small',
      'missing',
    ])
    wrapper.unmount()
  })

  it('enables sorting on both user columns', () => {
    const wrapper = mountView()
    const table = wrapper.findAllComponents({ name: 'VDataTable' })[0]
    const headers = table.props('headers')

    expect(
      headers.find((header) => header.value === 'studiesCount').sortable,
    ).toBe(true)
    expect(
      headers.find((header) => header.value === 'mediaSize').sortable,
    ).toBe(true)
    wrapper.unmount()
  })

  it('shows each study method icon and a fallback for unknown methods', () => {
    const wrapper = mountView()

    expect(
      wrapper
        .find('[data-row="heuristic"] [data-icon="mdi-clipboard-check"]')
        .exists(),
    ).toBe(true)
    expect(
      wrapper.find('[data-row="cards"] [data-icon="mdi-cards"]').exists(),
    ).toBe(true)
    expect(
      wrapper
        .find('[data-row="unknown"] [data-icon="mdi-flask-outline"]')
        .exists(),
    ).toBe(true)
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

    await wrapper
      .find(`[data-row="${id}"] [aria-label="superAdminDashboard.viewRawData"]`)
      .trigger('click')
    await flushPromises()

    expect(doc).toHaveBeenCalledWith(expect.anything(), collection, id)
    expect(getDocFromServer).toHaveBeenCalledWith(`${collection}/${id}`)
    expect(wrapper.find('.raw-data-content').text()).toBe(
      JSON.stringify(serverData, null, 2),
    )
    wrapper.unmount()
  })

  it('shows server errors rather than stale data', async () => {
    getDocFromServer.mockRejectedValue(new Error('permission-denied'))
    const wrapper = mountView()

    await wrapper
      .find('[data-row="small"] [aria-label="superAdminDashboard.viewRawData"]')
      .trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain(
      'superAdminDashboard.rawDataError permission-denied',
    )
    expect(wrapper.find('.raw-data-content').exists()).toBe(false)
    wrapper.unmount()
  })

  it('reports a document deleted from the server', async () => {
    getDocFromServer.mockResolvedValue({ exists: () => false })
    const wrapper = mountView()

    await wrapper
      .find('[data-row="small"] [aria-label="superAdminDashboard.viewRawData"]')
      .trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('superAdminDashboard.rawDataNotFound')
    expect(wrapper.find('.raw-data-content').exists()).toBe(false)
    wrapper.unmount()
  })

  it('does not replace a newer document with an older response', async () => {
    let resolveOld
    getDocFromServer
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveOld = resolve
          }),
      )
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ latest: true }),
      })
    const wrapper = mountView()

    await wrapper
      .find('[data-row="small"] [aria-label="superAdminDashboard.viewRawData"]')
      .trigger('click')
    await wrapper
      .find('[data-row="cards"] [aria-label="superAdminDashboard.viewRawData"]')
      .trigger('click')
    await flushPromises()
    resolveOld({ exists: () => true, data: () => ({ stale: true }) })
    await flushPromises()

    expect(wrapper.find('.raw-data-content').text()).toBe(
      '{\n  "latest": true\n}',
    )
    wrapper.unmount()
  })

  it('navigates to the dedicated user detail page', async () => {
    const wrapper = mountView()

    await wrapper.find('[data-row="small"] .user-detail-link').trigger('click')

    expect(mockRouter.push).toHaveBeenCalledWith({
      name: 'SuperAdminUserDetail',
      params: { userId: 'small' },
    })
    expect(getDocFromServer).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})
