import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import PostTestStep from '@/shared/components/steps/PostTestStep.vue'
import en from '@/app/plugins/locales/en.json'
import es from '@/app/plugins/locales/es.json'

const postTest = [
  { title: 'How easy was it?', textField: true },
  { title: 'Would you use it again?', textField: true },
]

const mountStep = (locale, props = {}) =>
  mount(PostTestStep, {
    props: {
      testTitle: 'Checkout study',
      postTest,
      postTestAnswer: [{ answer: '' }, { answer: '' }],
      ...props,
    },
    global: {
      plugins: [
        createI18n({
          legacy: false,
          locale,
          fallbackLocale: 'en',
          messages: { en, es },
        }),
      ],
      stubs: {
        ShowInfo: {
          props: ['title'],
          template: '<div><h1>{{ title }}</h1><slot name="content" /></div>',
        },
        'v-sheet': { template: '<div><slot /></div>' },
        'v-chip': { template: '<span><slot /></span>' },
        'v-progress-linear': true,
        'v-text-field': {
          props: ['placeholder'],
          template: '<input :placeholder="placeholder" />',
        },
        'v-radio-group': { template: '<div><slot /></div>' },
        'v-radio': true,
        'v-row': { template: '<div><slot /></div>' },
        'v-col': { template: '<div><slot /></div>' },
        'v-btn': { template: '<button><slot /></button>' },
        SusForm: {
          name: 'SusForm',
          props: ['modelValue', 'taskIndex'],
          template: '<div class="sus-form" />',
        },
      },
    },
  })

describe('PostTestStep', () => {
  it('shows the question header, answer field and buttons in Spanish', () => {
    const wrapper = mountStep('es')
    const text = wrapper.text()

    expect(text).toContain('Checkout study - Prueba posterior')
    expect(text).toContain('Pregunta 1')
    expect(text).toContain('2 en total')
    expect(text).toContain('Anterior')
    expect(text).toContain('Siguiente')
    expect(wrapper.find('input').attributes('placeholder')).toBe(
      'Escribe tu respuesta aquí...',
    )
    expect(text).not.toContain('Previous')
    expect(text).not.toContain('Question')
  })

  it('shows Hecho on the last question and the empty message in Spanish', () => {
    const last = mountStep('es', { postTest: [postTest[0]] })
    expect(last.text()).toContain('Hecho')
    expect(last.text()).not.toContain('Done')

    const empty = mountStep('es', { postTest: [], postTestAnswer: [] })
    expect(empty.text()).toContain(
      'Este estudio no tiene preguntas posteriores configuradas.',
    )
  })

  it('keeps the English text in English', () => {
    const wrapper = mountStep('en')
    const text = wrapper.text()

    expect(text).toContain('Checkout study - Post-Test')
    expect(text).toContain('Question 1')
    expect(text).toContain('2 total')
    expect(text).toContain('Next')
  })

  it('adds an empty answer for a question added after the answers were saved', async () => {
    const wrapper = mountStep('en', { postTestAnswer: [{ answer: 'Easy' }] })

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Next')
      .trigger('click')

    expect(wrapper.text()).toContain('Would you use it again?')
    const emitted = wrapper.emitted('update:postTestAnswer').at(-1)[0]
    expect(emitted.map((item) => item.answer)).toEqual(['Easy', ''])
  })

  it('does not write answers into the question objects', () => {
    const questions = [{ title: 'How easy was it?', textField: true }]
    const wrapper = mountStep('en', {
      postTest: questions,
      postTestAnswer: questions,
    })

    wrapper.vm.updateAnswer(0, 'Very easy')

    expect(questions[0].answer).toBeUndefined()
    const emitted = wrapper.emitted('update:postTestAnswer').at(-1)[0]
    expect(emitted[0].answer).toBe('Very easy')
  })

  describe('SUS variable', () => {
    const susPostTest = [
      { title: 'About the app', type: 'sus' },
      { title: 'Anything else?', textField: true },
    ]
    const buttonByText = (wrapper, label) =>
      wrapper.findAll('button').find((b) => b.text() === label)

    it('shows the SUS form and adds 10 empty SUS answers', () => {
      const wrapper = mountStep('en', { postTest: susPostTest })

      expect(wrapper.find('.sus-form').exists()).toBe(true)
      expect(wrapper.find('input').exists()).toBe(false)
      const emitted = wrapper.emitted('update:postTestAnswer').at(-1)[0]
      expect(emitted[0].susAnswers).toEqual(Array(10).fill(null))
      expect(emitted[1].susAnswers).toBeUndefined()
    })

    it('blocks Next until all 10 statements are answered', async () => {
      const wrapper = mountStep('en', { postTest: susPostTest })

      expect(buttonByText(wrapper, 'Next').attributes('disabled')).toBeDefined()
      expect(wrapper.text()).toContain(
        'Please answer all questions before continuing.',
      )

      wrapper
        .findComponent({ name: 'SusForm' })
        .vm.$emit('update:modelValue', [4, 2, 4, 2, 4, 2, 4, 2, 4, 2])
      await wrapper.vm.$nextTick()

      expect(
        buttonByText(wrapper, 'Next').attributes('disabled'),
      ).toBeUndefined()
      const emitted = wrapper.emitted('update:postTestAnswer').at(-1)[0]
      expect(emitted[0].susAnswers).toEqual([4, 2, 4, 2, 4, 2, 4, 2, 4, 2])
      expect(emitted[0].answer).toBe('')
    })

    it('keeps SUS answers that were already saved', () => {
      const saved = [5, 1, 5, 1, 5, 1, 5, 1, 5, 1]
      const wrapper = mountStep('en', {
        postTest: susPostTest,
        postTestAnswer: [{ answer: '', susAnswers: saved }, { answer: '' }],
      })

      expect(
        wrapper.findComponent({ name: 'SusForm' }).props('modelValue'),
      ).toEqual(saved)
      expect(
        buttonByText(wrapper, 'Next').attributes('disabled'),
      ).toBeUndefined()
    })

    it('treats a variable without a type as a normal question', () => {
      const wrapper = mountStep('en')

      expect(wrapper.find('.sus-form').exists()).toBe(false)
      expect(wrapper.find('input').exists()).toBe(true)
    })
  })
})
