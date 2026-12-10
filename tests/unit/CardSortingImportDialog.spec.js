import { flushPromises, mount } from '@vue/test-utils'
import CardSortingImportDialog from '@/ux/CardSorting/components/dialogs/CardSortingImportDialog.vue'
import CardSortingImportFilePanel from '@/ux/CardSorting/components/dialogs/import/CardSortingImportFilePanel.vue'

jest.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
  }),
}))

const mountDialog = (props = {}) =>
  mount(CardSortingImportDialog, {
    props: {
      dialog: true,
      type: 'card',
      ...props,
    },
    global: {
      mocks: {
        $t: (key, params) =>
          params ? `${key}:${JSON.stringify(params)}` : key,
      },
      stubs: {
        'v-dialog': {
          props: ['modelValue'],
          template: '<div v-if="modelValue" class="dialog-stub"><slot /></div>',
        },
        'v-card': { template: '<div><slot /></div>' },
        'v-card-title': { template: '<div><slot /></div>' },
        'v-card-text': { template: '<div><slot /></div>' },
        'v-card-actions': { template: '<div><slot /></div>' },
        'v-icon': { template: '<i><slot /></i>' },
        'v-chip': { template: '<span class="chip-stub"><slot /></span>' },
        'v-tabs': { template: '<div class="tabs-stub"><slot /></div>' },
        'v-tab': {
          props: ['value'],
          emits: ['click'],
          template:
            '<button type="button" class="tab-stub" @click="$emit(\'click\')"><slot /></button>',
        },
        'v-window': { template: '<div><slot /></div>' },
        'v-window-item': { template: '<div><slot /></div>' },
        'v-textarea': {
          props: ['modelValue'],
          emits: ['update:modelValue'],
          template:
            '<textarea class="import-input" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
        },
        'v-btn': {
          props: ['disabled', 'loading'],
          emits: ['click'],
          template:
            '<button type="button" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
        },
      },
    },
  })

describe('CardSortingImportDialog', () => {
  it('shows the updated hint and text/file tabs', () => {
    const wrapper = mountDialog()

    expect(wrapper.text()).toContain('CardSorting.importCardsHint')
    expect(wrapper.text()).toContain('CardSorting.importTabText')
    expect(wrapper.text()).toContain('CardSorting.importTabFile')
    expect(wrapper.text()).toContain('CardSorting.importTextLabelCards')
    expect(wrapper.find('.paste-btn').exists()).toBe(true)
    expect(wrapper.find('.example-csv-btn').exists()).toBe(true)
    expect(wrapper.text()).toContain('CardSorting.importFileExample')
  })

  it('shows the category label when importing categories', () => {
    const wrapper = mountDialog({ type: 'category' })

    expect(wrapper.text()).toContain('CardSorting.importTextLabelCategories')
  })

  it('pastes clipboard text into the text input', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        readText: jest.fn().mockResolvedValue('Checkout\nSearch'),
      },
    })

    const wrapper = mountDialog()
    await wrapper.find('.paste-btn').trigger('click')
    await wrapper.vm.$nextTick()

    expect(wrapper.find('.import-input').element.value).toBe('Checkout\nSearch')
  })

  it('emits one title per pasted line when importing cards', async () => {
    const wrapper = mountDialog()
    const input = wrapper.find('.import-input')
    await input.setValue('Checkout\nSearch\nProfile')

    const buttons = wrapper.findAll('button')
    await buttons.at(-1).trigger('click')

    expect(wrapper.emitted('import').at(-1)).toEqual([
      ['Checkout', 'Search', 'Profile'],
    ])
    expect(wrapper.emitted('update:dialog').at(-1)).toEqual([false])
  })

  it('does not import when every line is empty', async () => {
    const wrapper = mountDialog({ type: 'category' })
    await wrapper.find('.import-input').setValue('  \n\n')

    await wrapper.findAll('button').at(-1).trigger('click')

    expect(wrapper.emitted('import')).toBeUndefined()
  })

  it('imports titles from an uploaded txt file', async () => {
    const wrapper = mountDialog()
    const file = {
      name: 'cards.txt',
      text: async () => 'Checkout\nSearch\nProfile',
    }

    wrapper.vm.activeTab = 'file'
    const filePanel = wrapper.findComponent(CardSortingImportFilePanel)
    await filePanel.vm.applyFile(file)
    await wrapper.vm.$nextTick()

    const buttons = wrapper.findAll('button')
    await buttons.at(-1).trigger('click')

    expect(wrapper.emitted('import').at(-1)).toEqual([
      ['Checkout', 'Search', 'Profile'],
    ])
  })

  it.each(['card', 'category'])(
    'preserves commas and header-like titles in uploaded TXT %s titles',
    async (type) => {
      const wrapper = mountDialog({ type })
      wrapper.vm.activeTab = 'file'
      await wrapper.findComponent(CardSortingImportFilePanel).vm.applyFile({
        name: 'items.TXT',
        text: async () => 'title\nAccount, settings\nAccount, billing',
      })
      await wrapper.vm.$nextTick()
      await wrapper.findAll('button').at(-1).trigger('click')

      expect(wrapper.emitted('import').at(-1)).toEqual([
        ['title', 'Account, settings', 'Account, billing'],
      ])
    },
  )

  it.each(['card', 'category'])(
    'skips the header in single-column CSV %s imports',
    async (type) => {
      const wrapper = mountDialog({ type })
      wrapper.vm.activeTab = 'file'
      await wrapper.findComponent(CardSortingImportFilePanel).vm.applyFile({
        name: 'items.CSV',
        text: async () => '\r\n"TiTlE"\r\nCheckout\r\nSearch',
      })
      await wrapper.vm.$nextTick()
      await wrapper.findAll('button').at(-1).trigger('click')

      expect(wrapper.emitted('import').at(-1)).toEqual([['Checkout', 'Search']])
    },
  )

  it('imports the first CSV column without losing quoted commas or quotes', async () => {
    const wrapper = mountDialog()
    wrapper.vm.activeTab = 'file'
    await wrapper.findComponent(CardSortingImportFilePanel).vm.applyFile({
      name: 'cards.csv',
      text: async () =>
        'title,description\n"Account, settings",Preferences\n"Say ""hello""",Greeting',
    })
    await wrapper.vm.$nextTick()
    await wrapper.findAll('button').at(-1).trigger('click')

    expect(wrapper.emitted('import').at(-1)).toEqual([
      ['Account, settings', 'Say "hello"'],
    ])
  })

  describe.each(['card', 'category'])('BOM-prefixed CSV %s imports', (type) => {
    it.each([
      [
        'an unquoted header',
        'title\r\nCheckout\r\nSearch',
        ['Checkout', 'Search'],
      ],
      [
        'a quoted header',
        '"title"\r\nCheckout\r\nSearch',
        ['Checkout', 'Search'],
      ],
      [
        'a quoted header with multiple columns',
        '"title",description\r\nCheckout,Payment\r\nSearch,Navigation',
        ['Checkout', 'Search'],
      ],
      [
        'a quoted first title without a header',
        '"Account, ""settings""",Preferences\r\nSearch,Navigation',
        ['Account, "settings"', 'Search'],
      ],
    ])('handles %s', async (_description, text, titles) => {
      const wrapper = mountDialog({ type })
      wrapper.vm.activeTab = 'file'
      await wrapper.findComponent(CardSortingImportFilePanel).vm.applyFile({
        name: 'items.csv',
        text: async () => `\uFEFF${text}`,
      })
      await wrapper.vm.$nextTick()
      await wrapper.findAll('button').at(-1).trigger('click')

      expect(wrapper.emitted('import').at(-1)).toEqual([titles])
    })
  })

  const multilineDescription =
    'title,description\r\nNavigation,"Top navigation\r\nmobile menu"\r\nSearch,Find content'

  it.each([
    [
      'TXT',
      'cards.txt',
      'Account, settings\nAccount, billing',
      ['Account, settings', 'Account, billing'],
    ],
    ['CSV', 'cards.csv', 'title\nCheckout\nSearch', ['Checkout', 'Search']],
    [
      'CSV cards with a multiline description',
      'cards.csv',
      multilineDescription,
      ['Navigation', 'Search'],
    ],
    [
      'CSV categories with a multiline description',
      'categories.csv',
      multilineDescription,
      ['Navigation', 'Search'],
      'category',
    ],
    [
      'CSV with a multiline title and escaped quotes',
      'cards.csv',
      '\uFEFFtitle,description\n"Say ""hello""\nagain",Greeting\nSearch,Find content',
      ['Say "hello" again', 'Search'],
    ],
    [
      'CSV with an unclosed quoted description',
      'cards.csv',
      'title,description\nNavigation,"Unclosed description\nSearch,Find content',
      ['Navigation', 'Search'],
    ],
    [
      'CSV with an unclosed description before a quoted description',
      'cards.csv',
      'title,description\r\nNavigation,"Unclosed\r\nSearch,"Find content"\r\nDetails,Other',
      ['Navigation', 'Search', 'Details'],
    ],
    [
      'CSV with an unclosed description before a quoted multiline title',
      'cards.csv',
      'title,description\nNavigation,"Unclosed\n"Search\nresults",Find content',
      ['Navigation', 'Search results'],
    ],
    [
      'CSV with an unclosed description before a quoted leading comma',
      'cards.csv',
      'title,description\nNavigation,"Unclosed\nSearch,",Find content"\nDetails,Other',
      ['Navigation', 'Search', 'Details'],
    ],
  ])(
    'uses the %s parser for file-picker uploads',
    async (_format, name, text, titles, type = 'card') => {
      const wrapper = mountDialog({ type })
      wrapper.vm.activeTab = 'file'
      const input = wrapper.find('input[type="file"]')
      const file = new File([text], name, { type: 'text/plain' })
      Object.defineProperty(file, 'text', { value: async () => text })
      Object.defineProperty(input.element, 'files', { value: [file] })
      await input.trigger('change')
      await flushPromises()
      await wrapper.findAll('button').at(-1).trigger('click')

      expect(wrapper.emitted('import').at(-1)).toEqual([titles])
    },
  )

  it('preserves TXT commas after drag-and-drop and deduplicates full titles', async () => {
    const wrapper = mountDialog({ existingTitles: ['ACCOUNT, SETTINGS'] })
    wrapper.vm.activeTab = 'file'
    await wrapper.find('.file-drop').trigger('drop', {
      dataTransfer: {
        files: [
          {
            name: 'cards.txt',
            text: async () =>
              'Account, settings\nAccount, billing\naccount, billing',
          },
        ],
      },
    })
    await flushPromises()
    await wrapper.findAll('button').at(-1).trigger('click')

    expect(wrapper.emitted('import').at(-1)).toEqual([['Account, billing']])
  })

  it('preserves commas and header-like titles in pasted text', async () => {
    const wrapper = mountDialog()
    await wrapper
      .find('.import-input')
      .setValue('title\nAccount, settings\nAccount, billing')
    await wrapper.findAll('button').at(-1).trigger('click')

    expect(wrapper.emitted('import').at(-1)).toEqual([
      ['title', 'Account, settings', 'Account, billing'],
    ])
  })
})
