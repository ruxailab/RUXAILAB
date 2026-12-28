import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import TaskCompletionEditor from '@/ux/UserTest/components/UnmoderatedTestAnalytics/TaskCompletionEditor.vue'

const i18n = createI18n({
  legacy: false,
  locale: 'en',
  missingWarn: false,
  fallbackWarn: false,
  messages: {
    en: {
      analytics: {
        completed: 'Completed',
        couldNotFinish: 'Could not finish',
        completionOverride: {
          changed: 'Changed',
          participantMarked: 'Participant marked: {status}',
          markCompleted: 'Mark as completed',
          markCouldNotFinish: 'Mark as could not finish',
          editHint: 'Change completion status',
        },
      },
    },
  },
})

const slot = { template: '<div><slot /><slot name="activator" :props="{}" /></div>' }

const mountEditor = (props = {}) =>
  mount(TaskCompletionEditor, {
    props: {
      completed: true,
      attempted: true,
      statusLabel: 'Completed',
      statusColor: 'success',
      ...props,
    },
    global: {
      plugins: [i18n],
      stubs: {
        'v-menu': slot,
        'v-list': slot,
        'v-list-item': {
          template:
            '<button class="list-item" @click="$emit(\'click\')"><slot /><slot name="title" /></button>',
        },
        'v-list-item-title': { template: '<span><slot /></span>' },
        'v-chip': { template: '<span class="chip"><slot /></span>' },
        'v-icon': true,
        'v-tooltip': slot,
      },
    },
  })

describe('TaskCompletionEditor', () => {
  it('shows the changed badge when an admin overrode the outcome', () => {
    const wrapper = mountEditor({
      overridden: true,
      participantCompleted: true,
      completed: false,
      statusLabel: 'Could not finish',
    })

    expect(wrapper.get('[data-testid="task-completion-overridden"]').text()).toContain(
      'Changed',
    )
  })

  it('lets an admin mark the task as not finished', async () => {
    const wrapper = mountEditor({ editable: true })

    await wrapper.get('[data-testid="task-completion-mark-incomplete"]').trigger('click')

    expect(wrapper.emitted('change')?.[0]).toEqual([false])
  })
})
