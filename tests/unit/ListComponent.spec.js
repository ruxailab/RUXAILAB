import { shallowMount } from '@vue/test-utils'
import ListComponent from '@/shared/components/tables/ListComponent.vue'

jest.mock('@/store', () => ({ getters: { loading: false } }))
jest.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key) => key, locale: { value: 'en' } }),
}))

it('preserves interactive sorting for existing callers without a sort model', async () => {
  const wrapper = shallowMount(ListComponent, {
    props: { type: 'myTests', items: [] },
    global: {
      stubs: {
        VDataTable: {
          name: 'VDataTable',
          props: ['sortBy', 'headers'],
          emits: ['update:sortBy'],
          template: '<div />',
        },
      },
    },
  })
  const table = wrapper.findComponent({ name: 'VDataTable' })
  const sort = [{ key: 'name', order: 'asc' }]
  table.vm.$emit('update:sortBy', sort)
  await wrapper.vm.$nextTick()
  expect(table.props('sortBy')).toEqual(sort)
  expect(wrapper.emitted('update:sortBy')).toEqual([[sort]])
  expect(table.props('headers').map(({ key }) => key)).toEqual([
    'type', 'name', 'tags', 'owner', 'participants', 'creationDate',
  ])
  await wrapper.setProps({ sortBy: [{ key: 'creationDate', order: 'desc' }] })
  expect(table.props('sortBy')).toEqual([{ key: 'creationDate', order: 'desc' }])
  table.vm.$emit('update:sortBy', sort)
  await wrapper.vm.$nextTick()
  expect(table.props('sortBy')).toEqual(sort)
  wrapper.unmount()
})
