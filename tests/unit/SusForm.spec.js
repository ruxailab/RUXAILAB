import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import SusForm from '@/ux/UserTest/SusForm.vue'
import en from '@/app/plugins/locales/en.json'
import es from '@/app/plugins/locales/es.json'

jest.mock('vuex', () => ({ useStore: () => ({}) }))

const slot = { template: '<div><slot /></div>' }

const mountForm = (locale, modelValue) =>
  mount(SusForm, {
    props: { taskIndex: 0, ...(modelValue && { modelValue }) },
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
        'v-form': slot,
        'v-card': slot,
        'v-card-text': slot,
        'v-radio-group': slot,
        'v-radio': { template: '<div><slot name="label" /></div>' },
        'v-icon': true,
        'v-divider': true,
        'v-progress-linear': true,
      },
    },
  })

const englishStatements = [
  'I think that I would like to use this system frequently.',
  'I found the system unnecessarily complex.',
  'I thought the system was easy to use.',
  'I think that I would need the support of a technical person to be able to use this system.',
  'I found the various functions in this system were well integrated.',
  'I thought there was too much inconsistency in this system.',
  'I would imagine that most people would learn to use this system very quickly.',
  'I found the system very cumbersome to use.',
  'I felt very confident using the system.',
  'I needed to learn a lot of things before I could get going with this system.',
]

describe('SusForm', () => {
  it('shows the heading, instructions and progress in Spanish', () => {
    const text = mountForm('es').text()

    expect(text).toContain('Escala de Usabilidad del Sistema (SUS)')
    expect(text).toContain(
      'Evalúa el sistema que acabas de usar respondiendo las siguientes 10 preguntas. Califica cada afirmación en una escala de Muy en Desacuerdo a Muy de Acuerdo.',
    )
    expect(text).toContain('Todas las preguntas son obligatorias.')
    expect(text).toContain('Progreso: 0/10')
    expect(text).not.toContain('Progress')
  })

  it('shows the ten statements and the five answer labels in Spanish', () => {
    const text = mountForm('es').text()

    expect(text).toContain(
      'Creo que me gustaría usar este sistema con frecuencia.',
    )
    expect(text).toContain(
      'Necesité aprender muchas cosas antes de poder empezar a usar este sistema.',
    )
    for (const label of [
      'Muy en Desacuerdo',
      'En Desacuerdo',
      'Neutral',
      'De Acuerdo',
      'Muy de Acuerdo',
    ]) {
      expect(text).toContain(label)
    }
    expect(text).not.toContain('Strongly')
  })

  it('counts the answered statements', () => {
    const answers = [
      5,
      4,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]

    expect(mountForm('es', answers).text()).toContain('Progreso: 2/10')
  })

  it('keeps the English statements unchanged', () => {
    const text = mountForm('en').text()

    for (const statement of englishStatements) {
      expect(text).toContain(statement)
    }
    expect(text).toContain('Progress: 0/10')
    expect(text).toContain('System Usability Scale (SUS)')
    expect(text).toContain(
      'Please evaluate the system you just used by answering the following 10 questions. Rate each statement on a scale from Strongly Disagree to Strongly Agree.',
    )
  })
})
