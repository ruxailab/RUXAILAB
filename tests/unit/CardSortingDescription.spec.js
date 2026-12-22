import { mount } from '@vue/test-utils'
import CardSortingForm from '@/ux/CardSorting/components/dialogs/CardSortingForm.vue'
import CardSortingCard from '@/ux/CardSorting/components/CardSortingCard.vue'
import CardSortingTask from '@/ux/CardSorting/components/CardSortingTask.vue'

jest.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key) => key }),
}))

jest.mock('vuex', () => ({
  useStore: () => ({ getters: { test: { id: 'study-1' } } }),
}))

jest.mock('@/app/plugins/firebase', () => ({ storage: {} }))
jest.mock('firebase/storage', () => ({
  ref: jest.fn(),
  getDownloadURL: jest.fn(),
}))
jest.mock('@/shared/services/uploadManager', () => ({
  isUploadCancelled: () => false,
  uploadWithProgress: jest.fn(),
}))

describe('Card Sorting descriptions (HTML & legacy Delta)', () => {
  it('configures CardSortingForm QuillEditor with content-type="html" and normalizes empty/Delta descriptions', async () => {
    const QuillEditorStub = {
      name: 'QuillEditor',
      props: ['content', 'contentType', 'options'],
      emits: ['update:content'],
      template:
        '<div class="quill-stub" :data-content-type="contentType" :data-content="content" />',
    }

    const wrapper = mount(CardSortingForm, {
      props: {
        dialog: false,
        type: 'card',
        task: {},
        options: { card_description: true },
        isEdit: false,
      },
      global: {
        mocks: { $t: (key) => key },
        stubs: {
          QuillEditor: QuillEditorStub,
          'v-dialog': { template: '<div><slot /></div>' },
          'v-card': { template: '<div><slot /></div>' },
          'v-card-title': { template: '<div><slot /></div>' },
          'v-card-text': { template: '<div><slot /></div>' },
          'v-card-actions': { template: '<div><slot /></div>' },
          'v-btn': {
            emits: ['click'],
            template:
              '<button type="button" @click="$emit(\'click\')"><slot /></button>',
          },
          'v-icon': true,
          'v-spacer': true,
          'v-file-input': true,
          'v-text-field': {
            props: ['modelValue'],
            emits: ['update:modelValue'],
            template:
              '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
          },
          VForm: {
            methods: {
              validate: async () => ({ valid: true }),
              resetValidation: () => {},
            },
            template: '<form><slot /></form>',
          },
        },
      },
    })

    const quill = wrapper.findComponent(QuillEditorStub)
    expect(quill.attributes('data-content-type')).toBe('html')

    // Opening with a legacy Delta object normalizes it to HTML
    await wrapper.setProps({
      dialog: true,
      isEdit: true,
      task: {
        title: 'Checkout Flow',
        description: { ops: [{ insert: 'Legacy description\n' }] },
      },
    })
    expect(quill.props('content')).toBe('<p>Legacy description</p>')

    // Saving empty Quill HTML normalizes to ''
    await quill.vm.$emit('update:content', '<p><br></p>')
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('common.save'))
      .trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.emitted('save')[0][0]).toEqual({
      title: 'Checkout Flow',
      description: '',
      image: '',
    })

    // Saving non-empty Quill HTML preserves HTML string
    await quill.vm.$emit(
      'update:content',
      '<p>Updated <strong>cart</strong></p>',
    )
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('common.save'))
      .trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.emitted('save')[1][0]).toEqual({
      title: 'Checkout Flow',
      description: '<p>Updated <strong>cart</strong></p>',
      image: '',
    })
  })

  it('renders HTML and legacy Delta card descriptions in CardSortingCard without throwing', () => {
    const htmlWrapper = mount(CardSortingCard, {
      props: {
        element: {
          title: 'Checkout Flow',
          description: '<p>Step-by-step <strong>cart</strong> review</p>',
        },
        options: { card_description: true },
      },
      global: { stubs: { 'v-icon': true, 'v-tooltip': true } },
    })
    expect(htmlWrapper.find('.sorting-card__description').text()).toBe(
      'Step-by-step cart review',
    )

    const deltaWrapper = mount(CardSortingCard, {
      props: {
        element: {
          title: 'Legacy Card',
          description: { ops: [{ insert: 'Legacy delta card text\n' }] },
        },
        options: { card_description: true },
      },
      global: { stubs: { 'v-icon': true, 'v-tooltip': true } },
    })
    expect(deltaWrapper.find('.sorting-card__description').text()).toBe(
      'Legacy delta card text',
    )

    const emptyHtmlWrapper = mount(CardSortingCard, {
      props: {
        element: {
          title: 'Blank Card',
          description: '<p><br></p>',
        },
        options: { card_description: true },
      },
      global: { stubs: { 'v-icon': true, 'v-tooltip': true } },
    })
    expect(emptyHtmlWrapper.find('.sorting-card__description').exists()).toBe(
      false,
    )
  })

  it('renders HTML and legacy Delta category descriptions in CardSortingTask without [object Object]', async () => {
    const wrapper = mount(CardSortingTask, {
      props: {
        test: {
          testTitle: 'Test Card Sorting',
          testStructure: {
            cardSorting: {
              cards: [{ title: 'Card 1', description: '' }],
              categories: [
                {
                  id: 'cat-html',
                  title: 'HTML Category',
                  description: '<p><strong>Order</strong> pages</p>',
                },
                {
                  id: 'cat-delta',
                  title: 'Delta Category',
                  description: {
                    ops: [{ insert: 'Legacy category description\n' }],
                  },
                },
              ],
              options: {
                category_description: true,
                allow_create_categories: false,
              },
            },
          },
        },
        modelValue: {},
      },
      global: {
        mocks: { $t: (key) => key },
        stubs: {
          ShowInfo: { template: '<div><slot name="content" /></div>' },
          CardSortingCard: true,
          'v-divider': true,
          'v-container': { template: '<div><slot /></div>' },
          'v-progress-linear': true,
          'v-icon': true,
          'v-chip': true,
          'v-btn': true,
          'v-dialog': true,
          'v-card': true,
          'v-card-title': true,
          'v-card-text': true,
          'v-card-actions': true,
          'v-spacer': true,
          'v-text-field': true,
        },
      },
    })

    await wrapper.vm.$nextTick()

    const descriptions = wrapper
      .findAll('.sorting-column__description')
      .map((node) => node.text())
    expect(descriptions).toEqual(['Order pages', 'Legacy category description'])
  })
})
