import { mount } from '@vue/test-utils'
import TaskOptionToggleCard from '@/ux/UserTest/components/task-steps/TaskOptionToggleCard.vue'

const slot = { template: '<div><slot /></div>' }

const switchStub = {
  props: ['modelValue', 'color', 'hideDetails'],
  template: `
    <button
      data-test="switch"
      :data-color="color"
      @click="$emit('update:model-value', !modelValue)"
    />
  `,
}

const mountCard = (props = {}) =>
  mount(TaskOptionToggleCard, {
    props: {
      modelValue: false,
      icon: 'mdi-eye-outline',
      title: 'Eye Tracking',
      description: 'Track where participants look',
      ...props,
    },
    global: {
      stubs: {
        'v-card': slot,
        'v-card-text': slot,
        'v-row': slot,
        'v-col': slot,
        'v-icon': { template: '<span><slot /></span>' },
        'v-switch': switchStub,
      },
    },
  })

describe('TaskOptionToggleCard', () => {
  it('renders the icon, title and description', () => {
    const wrapper = mountCard()

    expect(wrapper.text()).toContain('mdi-eye-outline')
    expect(wrapper.text()).toContain('Eye Tracking')
    expect(wrapper.text()).toContain('Track where participants look')
  })

  it('renders the warning only when provided', () => {
    expect(mountCard().text()).not.toContain('Not recommended')

    const wrapper = mountCard({ warning: 'Not recommended' })

    expect(wrapper.text()).toContain('Not recommended')
    expect(wrapper.text()).toContain('mdi-alert-outline')
  })

  it('emits both update:modelValue and change when toggled', async () => {
    const wrapper = mountCard()

    await wrapper.get('[data-test="switch"]').trigger('click')

    expect(wrapper.emitted('update:modelValue')).toEqual([[true]])
    expect(wrapper.emitted('change')).toEqual([[true]])
  })

  it('highlights the icon only when enabled', () => {
    expect(mountCard().find('[color="grey-lighten-1"]').exists()).toBe(true)

    const wrapper = mountCard({ modelValue: true })

    expect(wrapper.find('[color="primary"]').exists()).toBe(true)
    expect(wrapper.find('[color="grey-lighten-1"]').exists()).toBe(false)
  })
})
