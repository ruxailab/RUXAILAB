import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import UpcomingWebinar from '@/features/dashboard/components/UpcomingWebinar.vue'
import en from '@/app/plugins/locales/en.json'
import es from '@/app/plugins/locales/es.json'

const fakeTimestamp = (date) => ({
  toDate: () => date,
})

const mountWebinar = async (locale, webinarData = {}) => {
  const wrapper = mount(UpcomingWebinar, {
    props: { webinarData },
    global: {
      plugins: [
        createI18n({
          legacy: false,
          locale,
          fallbackLocale: 'en',
          missingWarn: false,
          fallbackWarn: false,
          messages: { en, es },
        }),
      ],
      stubs: {
        'v-card': { template: '<div><slot /></div>' },
        'v-card-text': { template: '<div><slot /></div>' },
        'v-card-actions': { template: '<div><slot /></div>' },
        'v-row': { template: '<div><slot /></div>' },
        'v-col': { template: '<div><slot /></div>' },
        'v-img': true,
        'v-icon': true,
        'v-chip': {
          template: '<span class="v-chip" v-bind="$attrs"><slot /></span>',
        },
        'v-btn': {
          props: ['disabled'],
          template:
            '<button class="v-btn" :disabled="disabled" v-bind="$attrs"><slot /></button>',
        },
      },
    },
  })
  await flushPromises()
  return wrapper
}

describe('UpcomingWebinar', () => {
  const FIXED_NOW = new Date('2026-12-05T15:00:00.000Z')
  let openSpy

  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(FIXED_NOW)
    openSpy = jest.spyOn(window, 'open').mockImplementation(() => null)
  })

  afterEach(() => {
    openSpy.mockRestore()
    jest.useRealTimers()
  })

  const makeWebinar = (offsetMinutes) => ({
    title: 'RUXAILAB Office Hours',
    description: 'Live Q&A',
    date: fakeTimestamp(new Date(FIXED_NOW.getTime() + offsetMinutes * 60000)),
    link: 'https://example.com/webinar',
  })

  it.each([
    ['en', 'Live', 'Join Now'],
    ['es', 'En vivo', 'Únete ahora'],
  ])(
    'enables join button and pulse animation for live webinar in %s',
    async (locale, expectedChip, expectedBtn) => {
      const wrapper = await mountWebinar(locale, makeWebinar(-15))
      const chip = wrapper.find('.coming-soon-chip')
      const button = wrapper.find('.join-button')

      expect(chip.text()).toBe(expectedChip)
      expect(chip.classes()).toContain('pulse-animation')
      expect(button.text()).toBe(expectedBtn)
      expect(button.attributes('disabled')).toBeUndefined()

      await button.trigger('click')
      expect(openSpy).toHaveBeenCalledWith(
        'https://example.com/webinar',
        '_blank',
      )
    },
  )

  it.each([
    ['en', 'Today', 'Starting Today'],
    ['es', 'Hoy', 'Empieza hoy'],
  ])(
    'shows localized today button state in %s',
    async (locale, expectedChip, expectedBtn) => {
      const wrapper = await mountWebinar(locale, makeWebinar(120))
      const chip = wrapper.find('.coming-soon-chip')
      const button = wrapper.find('.join-button')

      expect(chip.text()).toBe(expectedChip)
      expect(chip.classes()).not.toContain('pulse-animation')
      expect(button.text()).toBe(expectedBtn)
      expect(button.attributes('disabled')).toBeDefined()
    },
  )

  it.each([
    ['en', 'Ended', 'Webinar Ended'],
    ['es', 'Finalizado', 'Webinar finalizado'],
  ])(
    'shows localized ended button state in %s',
    async (locale, expectedChip, expectedBtn) => {
      const wrapper = await mountWebinar(locale, makeWebinar(-120))
      const chip = wrapper.find('.coming-soon-chip')
      const button = wrapper.find('.join-button')

      expect(chip.text()).toBe(expectedChip)
      expect(chip.classes()).not.toContain('pulse-animation')
      expect(button.text()).toBe(expectedBtn)
      expect(button.attributes('disabled')).toBeDefined()
    },
  )

  it.each([
    ['en', 'Coming Soon'],
    ['es', 'Próximamente'],
  ])(
    'shows coming soon state when no webinar date is provided in %s',
    async (locale, expectedText) => {
      const wrapper = await mountWebinar(locale, {})
      const chip = wrapper.find('.coming-soon-chip')
      const button = wrapper.find('.join-button')

      expect(chip.text()).toBe(expectedText)
      expect(button.text()).toBe(expectedText)
      expect(button.attributes('disabled')).toBeDefined()
    },
  )
})
