import { shallowMount } from '@vue/test-utils'
import StudyTypeBadges from '@/shared/components/StudyTypeBadges.vue'

jest.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key, params) => params?.value ? `${key}:${params.value}` : key,
  }),
}))

const mountBadges = (props) => shallowMount(StudyTypeBadges, {
  props,
  global: {
    mocks: { $t: (key) => key },
    renderStubDefaultSlot: true,
    stubs: {
      VChip: {
        name: 'VChip',
        props: ['color', 'size'],
        template: '<div><slot /></div>',
      },
      VIcon: {
        name: 'VIcon',
        props: ['size'],
        template: '<i><slot /></i>',
      },
    },
  },
})

describe('StudyTypeBadges', () => {
  it('renders compact type and subtype badges using the method color and icon', () => {
    const wrapper = mountBadges({
      test: { testType: 'USER', subType: 'USER_MODERATED' },
      compact: true,
      showTypeAndSubtype: true,
    })
    const chips = wrapper.findAllComponents({ name: 'VChip' })
    expect(chips.map((chip) => chip.text())).toEqual([
      'mdi-account-voice studyMetadata.types.user',
      'mdi-account-voice studyMetadata.subtypes.moderated',
    ])
    expect(chips.map((chip) => chip.props('color'))).toEqual(['#4CAF50', '#4CAF50'])
    expect(chips.map((chip) => chip.props('size'))).toEqual(['small', 'small'])
    wrapper.unmount()
  })

  it('shows unknown type and subtype values and omits absent subtypes', async () => {
    const wrapper = mountBadges({
      test: { testType: 'UNKNOWN', subType: 'CUSTOM' },
      showTypeAndSubtype: true,
    })
    expect(wrapper.text()).toContain('UNKNOWN')
    expect(wrapper.text()).toContain('CUSTOM')
    await wrapper.setProps({ test: {} })
    expect(wrapper.text()).toContain('studyMetadata.unknownType')
    expect(wrapper.findAllComponents({ name: 'VChip' })).toHaveLength(1)
    wrapper.unmount()
  })

  it('shows only the type badge for card sorting without a subtype', () => {
    const wrapper = mountBadges({
      test: { testType: 'CARD_SORTING' },
      compact: true,
      showTypeAndSubtype: true,
    })
    expect(wrapper.findAllComponents({ name: 'VChip' }).map((chip) => chip.text())).toEqual([
      'mdi-cards studyMetadata.types.cardSorting',
    ])
    wrapper.unmount()
  })

  it('distinguishes heuristic subtypes', () => {
    const wrapper = mountBadges({
      test: { testType: 'HEURISTIC', subType: 'QUALITATIVE' },
      showTypeAndSubtype: true,
    })
    expect(wrapper.text()).toContain('studyMetadata.subtypes.qualitative')
    wrapper.unmount()
  })

  it('preserves the default method and category badges', () => {
    const wrapper = mountBadges({
      test: { testType: 'HEURISTIC', subType: 'QUALITATIVE' },
    })
    const chips = wrapper.findAllComponents({ name: 'VChip' })
    expect(chips.map((chip) => chip.text())).toEqual([
      'mdi-clipboard-check methods.definitions.HEURISTICS',
      'mdi-magnify-scan methods.categories.inspection',
    ])
    expect(chips.map((chip) => chip.props('size'))).toEqual(['large', 'large'])
    wrapper.unmount()
  })
})
