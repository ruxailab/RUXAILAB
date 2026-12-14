import { mount, shallowMount } from '@vue/test-utils'
import { QuillEditor } from '@vueup/vue-quill'
import CardSortingCard from '@/ux/CardSorting/components/CardSortingCard.vue'
import CardSortingForm from '@/ux/CardSorting/components/dialogs/CardSortingForm.vue'
import { descriptionToHtml } from '@/ux/CardSorting/utils/descriptionToHtml'

jest.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key) => key }),
}))
jest.mock('vuex', () => ({ useStore: () => ({ getters: {} }) }))
jest.mock('@/app/plugins/firebase', () => ({ storage: {} }))

const delta = {
  ops: [
    { insert: 'Orange ' },
    { insert: 'root', attributes: { bold: true } },
    { insert: ' vegetable\n' },
  ],
}

describe('descriptionToHtml', () => {
  it('returns HTML descriptions unchanged', () => {
    expect(descriptionToHtml('<p>Hello</p>')).toBe('<p>Hello</p>')
  })

  it('returns an empty string when there is no description', () => {
    expect(descriptionToHtml(undefined)).toBe('')
    expect(descriptionToHtml({ ops: [{ insert: '\n' }] })).toBe('')
  })

  it('converts a stored Delta, keeping formatting and lists', () => {
    expect(descriptionToHtml(delta)).toBe(
      '<p>Orange <strong>root</strong> vegetable</p>',
    )
    expect(
      descriptionToHtml({
        ops: [
          { insert: 'Pick one:\nred' },
          { insert: '\n', attributes: { list: 'bullet' } },
          { insert: 'green' },
          { insert: '\n', attributes: { list: 'bullet' } },
        ],
      }),
    ).toBe(
      '<p>Pick one:</p><ol><li data-list="bullet">red</li><li data-list="bullet">green</li></ol>',
    )
  })

  it('escapes text and drops unsafe links', () => {
    expect(
      descriptionToHtml({
        ops: [
          { insert: '<b>a</b> ' },
          { insert: 'x', attributes: { link: 'javascript:alert(1)' } },
          { insert: 'y', attributes: { link: 'https://example.com' } },
          { insert: '\n' },
        ],
      }),
    ).toBe('<p>&lt;b&gt;a&lt;/b&gt; x<a href="https://example.com">y</a></p>')
  })
})

describe('CardSortingCard description', () => {
  it.each([
    ['HTML', '<p>Orange <strong>root</strong> vegetable</p>'],
    ['a stored Delta', delta],
  ])('shows %s as plain text', (_, description) => {
    const wrapper = shallowMount(CardSortingCard, {
      props: {
        element: { title: 'Carrot', description },
        options: { card_description: true },
      },
    })

    expect(wrapper.find('.sorting-card__description').text()).toBe(
      'Orange root vegetable',
    )
  })

  it('decodes entities and keeps paragraphs apart', () => {
    const wrapper = shallowMount(CardSortingCard, {
      props: {
        element: {
          title: 'Carrot',
          description: '<p>Fruit &amp; veg</p><p>Fresh</p>',
        },
        options: { card_description: true },
      },
    })

    expect(wrapper.find('.sorting-card__description').text()).toBe(
      'Fruit & veg Fresh',
    )
  })
})

describe('CardSortingForm description', () => {
  it('edits descriptions as HTML and opens stored Deltas', async () => {
    const slot = { template: '<div><slot /></div>' }
    const wrapper = mount(CardSortingForm, {
      props: {
        dialog: false,
        type: 'card',
        isEdit: true,
        options: { card_description: true },
        task: { title: 'Carrot', description: delta },
      },
      global: {
        mocks: { $t: (key) => key },
        stubs: {
          QuillEditor: true,
          VForm: slot,
          'v-dialog': slot,
          'v-card': slot,
          'v-card-title': slot,
          'v-card-text': slot,
          'v-card-actions': slot,
          'v-btn': slot,
          'v-icon': slot,
          'v-text-field': true,
        },
      },
    })
    await wrapper.setProps({ dialog: true })

    const editor = wrapper.findComponent(QuillEditor)
    expect(editor.props('contentType')).toBe('html')
    expect(editor.props('content')).toBe(
      '<p>Orange <strong>root</strong> vegetable</p>',
    )
  })
})
