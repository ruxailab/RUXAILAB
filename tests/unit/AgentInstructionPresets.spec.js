import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createStore } from 'vuex'
import AgentsSection from '@/features/navigation/components/navbarSections/AgentsSection.vue'
import AIAgentController from '@/features/agents/controllers/AIAgentController'
import AgentModelProvider from '@/features/agents/services/AgentModelProvider'
import en from '@/app/plugins/locales/en.json'
import es from '@/app/plugins/locales/es.json'

jest.mock('@/features/agents/controllers/AIAgentController', () => ({
  __esModule: true,
  default: jest.fn(),
}))
jest.mock('@/features/agents/services/AgentModelProvider', () => ({
  __esModule: true,
  default: { listModels: jest.fn() },
}))

const slot = { template: '<div><slot /></div>' }
const select = {
  props: ['modelValue', 'items', 'label', 'itemTitle', 'itemValue', 'disabled'],
  emits: ['update:modelValue'],
  template: `<select :aria-label="label" :value="modelValue || ''" :disabled="disabled"
    @change="$emit('update:modelValue', $event.target.value || null)">
    <option value=""></option>
    <option v-for="item in items" :key="item[itemValue]" :value="item[itemValue]">
      {{ item[itemTitle] }}
    </option>
  </select>`,
}
const input = (tag) => ({
  props: ['modelValue', 'label'],
  emits: ['update:modelValue'],
  template: `<${tag} :aria-label="label" :value="modelValue"
    @input="$emit('update:modelValue', $event.target.value)" />`,
})
const stubs = {
  VAlert: slot,
  VChip: slot,
  VCard: slot,
  VCardTitle: slot,
  VCardSubtitle: slot,
  VCardText: slot,
  VCardActions: slot,
  VRow: slot,
  VCol: slot,
  VIcon: slot,
  VSpacer: slot,
  VDialog: {
    props: ['modelValue'],
    template: '<div v-if="modelValue" role="dialog"><slot /></div>',
  },
  VForm: {
    methods: {
      validate: async () => ({ valid: true }),
      resetValidation: () => {},
    },
    template: '<form @submit.prevent><slot /></form>',
  },
  VDataTable: {
    props: ['items'],
    template:
      '<div><slot v-for="item in items" name="item.actions" :item="item" /></div>',
  },
  VBtn: {
    props: ['disabled'],
    template: '<button type="button" :disabled="disabled"><slot /></button>',
  },
  VSelect: select,
  VAutocomplete: select,
  VTextField: input('input'),
  VTextarea: input('textarea'),
}

const button = (wrapper, label) =>
  wrapper.findAll('button').find((item) => item.text() === label)
const field = (wrapper, label) => wrapper.get(`[aria-label="${label}"]`)
const savedAgent = {
  id: 'agent-1',
  ownerId: 'owner-1',
  name: 'My reviewer',
  description: 'Custom agent',
  provider: 'openrouter',
  model: 'example/model',
  systemPrompt: 'Keep my original instructions.\n  Preserve formatting.',
  visibility: 'private',
  sharedWith: [],
}

describe('Agent instruction presets in the agent form', () => {
  let controller
  let wrapper

  beforeEach(() => {
    controller = {
      listAvailable: jest.fn().mockResolvedValue([]),
      createAgent: jest.fn().mockImplementation(async (data, ownerId) => ({
        ...data,
        id: 'agent-1',
        ownerId,
      })),
      updateAgent: jest.fn().mockImplementation(async (id, data, ownerId) => ({
        ...data,
        id,
        ownerId,
      })),
    }
    AIAgentController.mockImplementation(() => controller)
    AgentModelProvider.listModels.mockResolvedValue([
      { id: 'example/model', name: 'Example' },
    ])
  })

  afterEach(() => wrapper?.unmount())

  const openForm = async ({ agent, locale = 'en' } = {}) => {
    controller.listAvailable.mockResolvedValue(agent ? [{ ...agent }] : [])
    wrapper = mount(AgentsSection, {
      global: {
        plugins: [
          createI18n({ legacy: false, locale, messages: { en, es } }),
          createStore({ getters: { user: () => ({ id: 'owner-1' }) } }),
        ],
        stubs,
      },
    })
    await flushPromises()
    const messages = locale === 'es' ? es : en
    if (agent) {
      await field(wrapper, messages.agents.actions.edit).trigger('click')
    } else {
      await button(wrapper, messages.agents.actions.create).trigger('click')
    }
    await flushPromises()
  }

  it.each([
    'firstTime',
    'experienced',
    'limitedTechnicalExperience',
    'accessibility',
  ])(
    'previews %s without changing instructions until applied',
    async (presetId) => {
      await openForm()
      await field(wrapper, en.agents.presets.label).setValue(presetId)
      const expected = `${en.agents.presets[presetId].instructions}\n\n${en.agents.presets.guidance}`

      expect(wrapper.get('.preset-preview').text()).toBe(expected)
      expect(field(wrapper, en.agents.fields.instructions).element.value).toBe(
        '',
      )
      await button(wrapper, en.agents.presets.apply).trigger('click')

      expect(field(wrapper, en.agents.fields.instructions).element.value).toBe(
        expected,
      )
      expect(wrapper.find('.preset-preview').exists()).toBe(false)
      expect(field(wrapper, en.agents.presets.label).element.value).toBe('')
    },
  )

  it('preserves existing instructions when previewing, cancelling, or clearing a preset', async () => {
    await openForm({ agent: savedAgent })
    await field(wrapper, en.agents.presets.label).setValue('firstTime')
    expect(button(wrapper, en.agents.presets.apply)).toBeUndefined()
    await button(wrapper, en.agents.actions.cancel).trigger('click')
    expect(wrapper.find('.preset-preview').exists()).toBe(false)
    expect(field(wrapper, en.agents.fields.instructions).element.value).toBe(
      savedAgent.systemPrompt,
    )

    await field(wrapper, en.agents.presets.label).setValue('experienced')
    await field(wrapper, en.agents.presets.label).setValue('')
    expect(wrapper.find('.preset-preview').exists()).toBe(false)
    expect(field(wrapper, en.agents.fields.instructions).element.value).toBe(
      savedAgent.systemPrompt,
    )
  })

  it('appends to the latest edited instructions without losing existing text', async () => {
    await openForm({ agent: savedAgent })
    await field(wrapper, en.agents.presets.label).setValue('experienced')
    const edited = `${savedAgent.systemPrompt}\nNew instruction while previewing.`
    await field(wrapper, en.agents.fields.instructions).setValue(edited)
    const presetText = wrapper.get('.preset-preview').text()
    await button(wrapper, en.agents.presets.append).trigger('click')
    expect(field(wrapper, en.agents.fields.instructions).element.value).toBe(
      `${edited}\n\n${presetText}`,
    )
  })

  it('replaces only on request and saves edited text through systemPrompt without preset metadata', async () => {
    await openForm({ agent: savedAgent })
    await field(wrapper, en.agents.presets.label).setValue('accessibility')
    const presetText = wrapper.get('.preset-preview').text()
    await button(wrapper, en.agents.presets.replace).trigger('click')
    expect(field(wrapper, en.agents.fields.instructions).element.value).toBe(
      presetText,
    )

    const edited = `${presetText}\nFocus on the checkout form.`
    await field(wrapper, en.agents.fields.instructions).setValue(edited)
    await button(wrapper, en.agents.actions.save).trigger('click')
    await flushPromises()
    expect(controller.updateAgent).toHaveBeenCalledWith(
      'agent-1',
      {
        name: savedAgent.name,
        description: savedAgent.description,
        provider: savedAgent.provider,
        model: savedAgent.model,
        visibility: savedAgent.visibility,
        sharedWith: [],
        systemPrompt: edited,
      },
      'owner-1',
    )

    await field(wrapper, en.agents.actions.edit).trigger('click')
    expect(field(wrapper, en.agents.fields.instructions).element.value).toBe(
      edited,
    )
    expect(field(wrapper, en.agents.presets.label).element.value).toBe('')
  })

  it('saves a new agent with applied instructions and resets an unapplied preview between forms', async () => {
    await openForm()
    await field(wrapper, en.agents.presets.label).setValue('firstTime')
    const presetText = wrapper.get('.preset-preview').text()
    await button(wrapper, en.agents.presets.apply).trigger('click')
    await field(wrapper, en.agents.fields.name).setValue('New reviewer')
    await field(wrapper, en.agents.fields.model).setValue('example/model')
    await field(wrapper, en.agents.presets.label).setValue('experienced')
    await button(
      wrapper.get('[role="dialog"]'),
      en.agents.actions.create,
    ).trigger('click')
    await flushPromises()
    expect(controller.createAgent).toHaveBeenCalledWith(
      {
        name: 'New reviewer',
        description: '',
        provider: 'openrouter',
        model: 'example/model',
        visibility: 'private',
        sharedWith: [],
        systemPrompt: presetText,
      },
      'owner-1',
    )

    await button(wrapper, en.agents.actions.create).trigger('click')
    expect(wrapper.find('.preset-preview').exists()).toBe(false)
    expect(field(wrapper, en.agents.fields.instructions).element.value).toBe('')
  })

  it('uses the active locale for both the preview and inserted instructions', async () => {
    await openForm({ locale: 'es' })
    await field(wrapper, es.agents.presets.label).setValue('firstTime')
    const expected = `${es.agents.presets.firstTime.instructions}\n\n${es.agents.presets.guidance}`
    expect(wrapper.get('.preset-preview').text()).toBe(expected)
    await button(wrapper, es.agents.presets.apply).trigger('click')
    expect(field(wrapper, es.agents.fields.instructions).element.value).toBe(
      expected,
    )
  })
})
