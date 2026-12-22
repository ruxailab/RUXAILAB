import { shallowMount } from '@vue/test-utils'
import { useRouter } from 'vue-router'
import { useStore } from 'vuex'
import { useI18n } from 'vue-i18n'
import ParticipantsInfo from '@/ux/UserTest/components/manager/ParticipantsInfo.vue'
import TasksInfo from '@/ux/UserTest/components/manager/TasksInfo.vue'
import StorageInfo from '@/ux/UserTest/components/manager/StorageInfo.vue'
import { USER_STUDY_SUBTYPES } from '@/shared/constants/methodDefinitions'

jest.mock('vue-router', () => ({ useRouter: jest.fn() }))
jest.mock('vuex', () => ({ useStore: jest.fn() }))
jest.mock('vue-i18n', () => ({ useI18n: jest.fn() }))
jest.mock('@/shared/composables/useStorageFiles', () => {
  const { ref } = require('vue')
  return {
    useStorageFiles: () => ({
      loading: ref(false),
      filteredFiles: ref([]),
      accountUsedBytes: ref(0),
      typeBreakdown: ref([]),
      storageQuotaBytes: 1024 * 1024,
    }),
  }
})

const cardStubs = {
  'v-card': { template: '<div><slot /></div>' },
  'v-card-text': { template: '<div><slot /></div>' },
  'v-card-actions': { template: '<div><slot /></div>' },
  'v-chip': { template: '<span><slot /></span>' },
  'v-icon': { template: '<i />' },
  'v-progress-circular': { template: '<div />' },
  'v-progress-linear': { template: '<div />' },
  'v-spacer': { template: '<span />' },
  'v-btn': {
    props: ['disabled'],
    emits: ['click'],
    template:
      '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
  },
}

const makeStudy = (overrides = {}) => ({
  id: 'study-123',
  testType: 'USER',
  subType: USER_STUDY_SUBTYPES.MODERATED,
  testAdmin: { userDocId: 'admin-1' },
  cooperators: [],
  testStructure: {
    userTasks: [{ taskName: 'Task 1', taskType: 'text-area' }],
  },
  ...overrides,
})

describe('UserTest manager dashboard cards navigation', () => {
  let router

  beforeEach(() => {
    router = { push: jest.fn() }
    useRouter.mockReturnValue(router)
    useI18n.mockReturnValue({ t: (key) => key })
    useStore.mockReturnValue({
      getters: {
        allAnswersList: [],
        user: { id: 'admin-1', accessLevel: 1 },
      },
    })
  })

  it.each([
    [
      'moderated user study',
      { testType: 'USER', subType: USER_STUDY_SUBTYPES.MODERATED },
      'userTest/moderated',
    ],
    [
      'unmoderated user study',
      { testType: 'USER', subType: USER_STUDY_SUBTYPES.UNMODERATED },
      'userTest/unmoderated',
    ],
    [
      'legacy user study without subType',
      { testType: 'USER', subType: undefined },
      'userTest/unmoderated',
    ],
  ])(
    'routes all manager cards to the expected %s paths',
    async (_, studyOverrides, expectedBase) => {
      const test = makeStudy(studyOverrides)

      const participants = shallowMount(ParticipantsInfo, {
        props: { test },
        global: { stubs: cardStubs },
      })
      await participants.find('button').trigger('click')
      expect(router.push).toHaveBeenCalledWith(
        `/${expectedBase}/cooperators/study-123`,
      )
      participants.unmount()

      router.push.mockClear()

      const tasks = shallowMount(TasksInfo, {
        props: { test },
        global: { stubs: cardStubs },
      })
      await tasks.find('button').trigger('click')
      expect(router.push).toHaveBeenCalledWith(
        `/${expectedBase}/results/study-123#tasks`,
      )
      tasks.unmount()

      router.push.mockClear()

      const storage = shallowMount(StorageInfo, {
        props: { test },
        global: { stubs: cardStubs },
      })
      await storage.find('button').trigger('click')
      expect(router.push).toHaveBeenCalledWith(
        `/${expectedBase}/storage/study-123`,
      )
      storage.unmount()
    },
  )

  it('falls back to /userTest/unmoderated when testType is missing', async () => {
    const test = makeStudy({ testType: undefined, subType: undefined })

    const participants = shallowMount(ParticipantsInfo, {
      props: { test },
      global: { stubs: cardStubs },
    })
    await participants.find('button').trigger('click')
    expect(router.push).toHaveBeenCalledWith(
      '/userTest/unmoderated/cooperators/study-123',
    )
    participants.unmount()

    router.push.mockClear()

    const tasks = shallowMount(TasksInfo, {
      props: { test },
      global: { stubs: cardStubs },
    })
    await tasks.find('button').trigger('click')
    expect(router.push).toHaveBeenCalledWith(
      '/userTest/unmoderated/results/study-123#tasks',
    )
    tasks.unmount()

    const storage = shallowMount(StorageInfo, {
      props: { test },
      global: { stubs: cardStubs },
    })
    expect(storage.find('button').element.disabled).toBe(true)
    storage.unmount()
  })
})
