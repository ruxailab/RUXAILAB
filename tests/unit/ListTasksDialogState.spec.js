import { mount, flushPromises } from '@vue/test-utils'
import { createStore } from 'vuex'
import { createI18n } from 'vue-i18n'
import ListTasks from '@/ux/UserTest/components/ListTasks.vue'
import FormDialog from '@/ux/UserTest/components/FormDialog.vue'
import FormTask from '@/ux/UserTest/components/FormTask.vue'
import Task from '@/ux/UserTest/models/Task'
import { showError } from '@/shared/utils/toast'

jest.mock('@/shared/utils/toast', () => ({
  showError: jest.fn(),
}))

const i18n = createI18n({
  legacy: false,
  locale: 'en',
  missingWarn: false,
  fallbackWarn: false,
  messages: { en: {} },
})

const createStubStore = (initialTasks, { setTasksImpl } = {}) => {
  const userTasks = initialTasks.map((t) => ({ ...t }))
  const setTasksSpy = jest.fn(setTasksImpl || (() => Promise.resolve()))

  const store = createStore({
    modules: {
      UserStudy: {
        namespaced: true,
        getters: {
          tasks: () => userTasks,
        },
        actions: {
          setTasks: (_, tasks) => setTasksSpy(tasks),
        },
      },
      Tests: {
        state: {
          Test: {
            testStructure: {
              userTasks,
            },
          },
        },
      },
    },
  })

  return { store, userTasks, setTasksSpy }
}

const slotStub = {
  template: '<div><slot /></div>',
}

const mountListTasks = (initialTasks, storeOptions = {}) => {
  const { store, userTasks, setTasksSpy } = createStubStore(
    initialTasks,
    storeOptions,
  )

  const wrapper = mount(ListTasks, {
    global: {
      plugins: [store, i18n],
      mocks: {
        $vuetify: {
          theme: { current: { colors: { 'on-surface': '#000' } } },
        },
      },
      stubs: {
        VRow: slotStub,
        VCol: slotStub,
        VCard: slotStub,
        VCardTitle: slotStub,
        VCardText: slotStub,
        VCardActions: slotStub,
        VDivider: true,
        VSpacer: true,
        VIcon: true,
        VChip: slotStub,
        VBtn: {
          emits: ['click'],
          template: '<button @click="$emit(\'click\')"><slot /></button>',
        },
        VDialog: {
          props: ['modelValue'],
          emits: ['update:modelValue'],
          template: '<div v-if="modelValue"><slot /></div>',
        },
        VDataTable: {
          props: ['items'],
          template: '<div class="tasks-table">{{ items.length }}</div>',
        },
        VDataTableRow: true,
        Draggable: true,
        FormDialog: {
          name: 'FormDialog',
          props: ['dialog', 'task', 'isTemplate'],
          emits: ['update:dialog', 'update:task', 'addTask'],
          template: '<div class="form-dialog-stub" />',
        },
      },
    },
  })

  return { wrapper, userTasks, setTasksSpy }
}

describe('ListTasks and task dialog state', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('adds a new task instead of overwriting after canceling an edit', async () => {
    const initialTasks = [
      { taskName: 'Task 1', taskDescription: 'Desc 1', taskType: 'text-area' },
      { taskName: 'Task 2', taskDescription: 'Desc 2', taskType: 'sus' },
    ]
    const { wrapper, setTasksSpy } = mountListTasks(initialTasks)
    const formDialog = wrapper.findComponent({ name: 'FormDialog' })

    // Open edit on row 0, then cancel
    wrapper.vm.editItem(wrapper.vm.allTasks[0])
    await wrapper.vm.$nextTick()
    expect(formDialog.props('dialog')).toBe(true)

    formDialog.vm.$emit('update:dialog', false)
    await wrapper.vm.$nextTick()
    expect(formDialog.props('dialog')).toBe(false)

    // Open Add New Task and save Task 3
    wrapper.vm.openCreateDialog()
    await wrapper.vm.$nextTick()
    expect(formDialog.props('dialog')).toBe(true)
    expect(formDialog.props('task').taskName).toBeNull()

    formDialog.vm.$emit(
      'addTask',
      new Task({
        taskName: 'New Task 3',
        taskDescription: 'Desc 3',
        taskType: 'text-area',
      }),
    )
    await flushPromises()

    expect(setTasksSpy).toHaveBeenCalledTimes(1)
    expect(wrapper.vm.allTasks).toHaveLength(3)
    expect(wrapper.vm.allTasks[0].taskName).toBe('Task 1')
    expect(wrapper.vm.allTasks[2].taskName).toBe('New Task 3')
  })

  it('handles plain-object task submissions and surfaces save errors', async () => {
    const initialTasks = [
      { taskName: 'Task 1', taskDescription: 'Desc 1', taskType: 'text-area' },
    ]
    const { wrapper, setTasksSpy } = mountListTasks(initialTasks, {
      setTasksImpl: () => Promise.reject(new Error('save failed')),
    })
    const formDialog = wrapper.findComponent({ name: 'FormDialog' })

    wrapper.vm.openCreateDialog()
    await wrapper.vm.$nextTick()

    // Plain object without .toFirestore()
    formDialog.vm.$emit('addTask', {
      taskName: 'Plain Task',
      taskDescription: 'Plain Desc',
      taskType: 'no-answer',
    })
    await flushPromises()

    expect(setTasksSpy).toHaveBeenCalledTimes(1)
    expect(showError).toHaveBeenCalledWith('errors.globalError')
  })

  it('resets FormDialog and FormTask state on cancel and keeps Task instance', async () => {
    const stepStub = { template: '<div />' }
    const wrapper = mount(FormDialog, {
      props: {
        dialog: true,
        task: new Task({
          taskName: 'Initial Task',
          taskDescription: 'Initial Desc',
          taskType: 'text-area',
        }),
      },
      global: {
        plugins: [i18n],
        stubs: {
          VDialog: slotStub,
          VCard: slotStub,
          VCardTitle: slotStub,
          VCardText: slotStub,
          VIcon: true,
          VBtn: {
            emits: ['click'],
            template: '<button @click="$emit(\'click\')"><slot /></button>',
          },
          VStepper: {
            props: ['modelValue'],
            template: '<div><slot /></div>',
          },
          VStepperHeader: slotStub,
          VStepperItem: true,
          VDivider: true,
          TaskBasicInfo: {
            name: 'TaskBasicInfo',
            template: '<div />',
            methods: {
              checkDescriptionValidation: () => true,
              checkTaskNameValidation: () => true,
            },
          },
          TaskConfiguration: stepStub,
          TaskAdvancedOptions: stepStub,
          TaskPreview: stepStub,
        },
      },
    })

    const formTask = wrapper.findComponent(FormTask)
    formTask.vm.step = '3'
    await wrapper.vm.$nextTick()

    // Cancel closes the dialog -> FormDialog resets FormTask step and localTask
    await wrapper.setProps({ dialog: false })
    await wrapper.vm.$nextTick()
    expect(formTask.vm.step).toBe('1')
    expect(formTask.vm.localTask).toBeInstanceOf(Task)
    expect(formTask.vm.localTask.taskName).toBeNull()

    // Reopening with a different task syncs FormTask cleanly
    await wrapper.setProps({
      dialog: true,
      task: new Task({
        taskName: 'Second Task',
        taskDescription: 'Second Desc',
        taskType: 'sus',
      }),
    })
    await wrapper.vm.$nextTick()
    expect(formTask.vm.step).toBe('1')
    expect(formTask.vm.localTask).toBeInstanceOf(Task)
    expect(formTask.vm.localTask.taskName).toBe('Second Task')
  })
})
