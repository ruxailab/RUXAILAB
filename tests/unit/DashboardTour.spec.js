import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import DashboardTour from '@/features/dashboard/components/DashboardTour.vue'

jest.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key, params) =>
      params ? `${key}:${params.current}/${params.total}` : key,
  }),
}))

const rectangle = (left = 100, top = 100, width = 200, height = 40) => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
})

describe('DashboardTour', () => {
  let wrapper
  let app
  let restart
  let targets
  let steps
  let prepareStep

  const flushTour = async (attempts = 36) => {
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      await Promise.resolve()
      await nextTick()
      jest.runOnlyPendingTimers()
    }
    await nextTick()
  }
  const mountTour = (props = {}) => {
    wrapper = mount(DashboardTour, {
      attachTo: document.body,
      props: { steps, prepareStep, restoreFocus: restart, ...props },
    })
    return wrapper
  }
  const button = (action) =>
    document.querySelector(`[data-tour-action="${action}"]`)
  const title = () =>
    document.querySelector('#dashboard-tour-title')?.textContent
  const key = (value, options = {}) =>
    document.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: value,
        bubbles: true,
        cancelable: true,
        ...options,
      }),
    )

  beforeEach(() => {
    jest.useFakeTimers()
    app = document.createElement('main')
    document.body.appendChild(app)
    restart = document.createElement('button')
    restart.textContent = 'Take a tour'
    app.appendChild(restart)
    restart.focus()
    targets = ['overview', 'create', 'studies', 'help'].map((id) => {
      const element = document.createElement('button')
      element.id = id
      element.getBoundingClientRect = jest.fn(() => rectangle())
      element.scrollIntoView = jest.fn()
      app.appendChild(element)
      return element
    })
    steps = targets.map((target) => ({
      id: target.id,
      target: `#${target.id}`,
      title: target.id,
      description: `${target.id} description`,
    }))
    prepareStep = jest.fn().mockResolvedValue()
    Object.defineProperty(window, 'innerWidth', {
      value: 1024,
      configurable: true,
      writable: true,
    })
    Object.defineProperty(window, 'innerHeight', {
      value: 768,
      configurable: true,
      writable: true,
    })
  })

  afterEach(async () => {
    wrapper?.unmount()
    wrapper = null
    await nextTick()
    document.body.innerHTML = ''
    jest.restoreAllMocks()
    jest.useRealTimers()
  })

  it('highlights prepared targets, navigates both ways, and finishes once', async () => {
    mountTour()
    await flushTour()
    expect(title()).toBe('overview')
    expect(prepareStep).toHaveBeenLastCalledWith(steps[0])
    expect(button('back').disabled).toBe(true)
    expect(
      document.querySelector('.dashboard-tour__highlight').style.left,
    ).toBe('96px')

    button('next').click()
    await flushTour()
    expect(title()).toBe('create')
    expect(document.querySelectorAll('#dashboard-tour-title')).toHaveLength(1)
    expect(
      document.querySelectorAll('#dashboard-tour-description'),
    ).toHaveLength(1)
    expect(document.activeElement).toBe(
      document.querySelector('#dashboard-tour-title'),
    )
    button('back').click()
    await flushTour()
    expect(title()).toBe('overview')
    expect(document.activeElement).toBe(
      document.querySelector('#dashboard-tour-title'),
    )

    for (let index = 1; index < steps.length; index += 1) {
      button('next').click()
      await flushTour()
    }
    expect(button('next').textContent).toBe('Dashboard.tour.finish')
    button('next').click()
    await flushTour()
    key('Escape')
    expect(wrapper.emitted('close')).toEqual([['completed']])
    expect(document.activeElement).toBe(restart)
    expect(app.hasAttribute('inert')).toBe(false)
  })

  it('supports arrows, Escape, and keyboard focus cycling within the dialog', async () => {
    mountTour()
    await flushTour()
    expect(document.activeElement.id).toBe('dashboard-tour-title')
    expect(app.hasAttribute('inert')).toBe(true)
    key('Tab')
    expect(document.activeElement).toBe(button('skip'))
    key('Tab', { shiftKey: true })
    expect(document.activeElement).toBe(button('next'))
    key('Tab')
    expect(document.activeElement).toBe(button('skip'))
    targets[0].focus()
    expect(document.activeElement.id).toBe('dashboard-tour-title')

    key('ArrowRight')
    await flushTour()
    expect(title()).toBe('create')
    key('ArrowLeft')
    await flushTour()
    expect(title()).toBe('overview')
    key('Escape')
    await nextTick()
    expect(wrapper.emitted('close')).toEqual([['dismissed']])
    expect(document.activeElement).toBe(restart)
  })

  it('animates the step content in the navigation direction and keeps the controls mounted', async () => {
    mountTour()
    await flushTour()
    const tour = document.querySelector('.dashboard-tour')
    const track = tour.querySelector('.dashboard-tour__track')
    const step = () => tour.querySelector('.dashboard-tour__step')
    const firstStep = step()
    const next = button('next')
    expect(tour.dataset.direction).toBeUndefined()
    expect(track.style.getPropertyValue('--progress')).toBe('0.25')

    next.click()
    await flushTour()
    expect(tour.dataset.direction).toBe('forward')
    expect(step()).not.toBe(firstStep)
    expect(button('next')).toBe(next)
    expect(track.style.getPropertyValue('--progress')).toBe('0.5')

    const interruptedStep = step()
    key('ArrowLeft')
    await flushTour()
    interruptedStep.dispatchEvent(new Event('animationcancel'))
    await nextTick()
    expect(tour.dataset.direction).toBe('backward')
    expect(track.style.getPropertyValue('--progress')).toBe('0.25')
    step().dispatchEvent(new Event('animationend'))
    await flushTour()
    expect(tour.dataset.direction).toBeUndefined()
  })

  it('changes steps without starting motion when reduced motion is requested', async () => {
    const originalMatchMedia = window.matchMedia
    window.matchMedia = (query) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
    })
    try {
      mountTour()
      await flushTour()
      key('ArrowRight')
      await flushTour()
      expect(title()).toBe('create')
      expect(
        document.querySelector('.dashboard-tour').dataset.direction,
      ).toBeUndefined()
      expect(document.activeElement.id).toBe('dashboard-tour-title')
    } finally {
      window.matchMedia = originalMatchMedia
    }
  })

  it.each(['scroll', 'resize'])(
    'tracks the target immediately when a %s interrupts a step change',
    async (event) => {
      targets[1].getBoundingClientRect.mockReturnValue(rectangle(50, 240))
      mountTour()
      await flushTour()
      key('ArrowRight')
      await flushTour()
      const tour = document.querySelector('.dashboard-tour')
      const highlight = tour.querySelector('.dashboard-tour__highlight')
      expect(tour.dataset.direction).toBe('forward')
      expect(highlight.style.top).toBe('236px')

      targets[1].getBoundingClientRect.mockReturnValue(rectangle(50, 120))
      window.dispatchEvent(new Event(event))
      await flushTour()
      expect(tour.dataset.direction).toBeUndefined()
      expect(highlight.style.top).toBe('116px')
      expect(tour.querySelector('dialog').style.top).toBe('120px')

      key('ArrowRight')
      await flushTour()
      expect(tour.dataset.direction).toBe('forward')
    },
  )

  it('skips missing targets and targets hidden by an ancestor without losing Back history', async () => {
    targets[0].remove()
    const hiddenParent = document.createElement('div')
    hiddenParent.style.display = 'none'
    app.appendChild(hiddenParent)
    hiddenParent.appendChild(targets[2])
    mountTour()
    await flushTour()
    expect(title()).toBe('create')
    expect(button('back').disabled).toBe(true)
    button('next').click()
    await flushTour()
    expect(title()).toBe('help')
    button('back').click()
    await flushTour()
    expect(title()).toBe('create')
    expect(button('back').disabled).toBe(true)
  })

  it('restores focus after the parent enables the restart action', async () => {
    restart.disabled = true
    mountTour({
      onClose: () =>
        nextTick(() => {
          restart.disabled = false
        }),
    })
    await flushTour()
    button('skip').click()
    await flushTour()
    expect(document.activeElement).toBe(restart)
  })

  it('dismisses when no targets are available and tolerates preparation failures', async () => {
    prepareStep.mockRejectedValue(new Error('Target unavailable'))
    mountTour()
    await flushTour()
    expect(prepareStep).toHaveBeenCalledTimes(steps.length)
    expect(wrapper.emitted('close')).toEqual([['dismissed']])
    expect(document.activeElement).toBe(restart)
  })

  it('can skip pending preparation and does not activate a target after dismissal', async () => {
    let resolvePreparation
    prepareStep.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePreparation = resolve
        }),
    )
    mountTour()
    await nextTick()
    key('ArrowRight')
    expect(prepareStep).toHaveBeenCalledTimes(1)
    button('skip').click()
    await nextTick()
    expect(wrapper.emitted('close')).toEqual([['dismissed']])
    resolvePreparation()
    await flushTour()
    expect(targets[0].scrollIntoView).not.toHaveBeenCalled()
    expect(app.hasAttribute('inert')).toBe(false)
  })

  it('restores existing inert state and cleans up keyboard handlers on unmount', async () => {
    app.setAttribute('inert', 'existing')
    mountTour()
    await flushTour()
    wrapper.unmount()
    const emitted = wrapper.emitted('close')
    wrapper = null
    await nextTick()
    key('Escape')
    expect(emitted).toBeUndefined()
    expect(app.getAttribute('inert')).toBe('existing')
    expect(jest.getTimerCount()).toBe(0)
  })

  it('keeps the panel inside a mobile viewport and updates the highlight after resize', async () => {
    window.innerWidth = 320
    window.innerHeight = 568
    targets[0].getBoundingClientRect.mockReturnValue(rectangle(8, 440, 280, 48))
    mountTour()
    await flushTour()
    let panel = document.querySelector('.dashboard-tour__panel')
    expect(panel.style.width).toBe('288px')
    expect(panel.style.left).toBe('16px')
    expect(Number.parseFloat(panel.style.top)).toBeGreaterThanOrEqual(16)

    targets[0].getBoundingClientRect.mockReturnValue(rectangle(12, 80, 240, 48))
    window.dispatchEvent(new Event('resize'))
    await flushTour()
    expect(document.querySelector('.dashboard-tour__highlight').style.top).toBe(
      '76px',
    )
    panel = document.querySelector('.dashboard-tour__panel')
    expect(Number.parseFloat(panel.style.top)).toBeGreaterThanOrEqual(16)
  })

  it('waits for the drawer transition before measuring a sidebar target', async () => {
    let animating = true
    app.getAnimations = jest.fn(() =>
      animating ? [{ playState: 'running' }] : [],
    )
    mountTour()
    await flushTour(12)
    expect(button('next').disabled).toBe(true)
    animating = false
    await flushTour()
    expect(button('next').disabled).toBe(false)
    expect(targets[0].scrollIntoView).toHaveBeenCalled()
  })

  it('keeps Create as the next step while the mobile drawer becomes visible', async () => {
    const drawer = document.createElement('aside')
    drawer.style.visibility = 'hidden'
    app.appendChild(drawer)
    drawer.appendChild(targets[1])
    prepareStep.mockImplementation(async (step) => {
      if (step.id === 'create') {
        window.setTimeout(() => {
          drawer.style.visibility = 'visible'
        }, 100)
      }
    })
    mountTour()
    await flushTour()
    expect(title()).toBe('overview')

    button('next').click()
    await flushTour()

    expect(title()).toBe('create')
    expect(prepareStep).toHaveBeenLastCalledWith(steps[1])
    expect(targets[1].scrollIntoView).toHaveBeenCalled()
  })

  it('waits for rendered frames when timers advance ahead of the drawer animation', async () => {
    mountTour()
    await flushTour()
    const frames = new Map()
    let frameId = 0
    jest
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((callback) => {
        frames.set(++frameId, callback)
        return frameId
      })
    jest
      .spyOn(window, 'cancelAnimationFrame')
      .mockImplementation((id) => frames.delete(id))
    let animating = true
    targets[1].getAnimations = () =>
      animating ? [{ playState: 'running', currentTime: 0 }] : []
    targets[1].getBoundingClientRect.mockImplementation(() =>
      animating ? rectangle(-264, 100) : rectangle(),
    )

    button('next').click()
    await flushTour()
    expect(title()).toBe('overview')
    expect(prepareStep).toHaveBeenLastCalledWith(steps[1])
    expect(targets[1].scrollIntoView).not.toHaveBeenCalled()

    animating = false
    for (let renderedFrame = 0; renderedFrame < 4; renderedFrame += 1) {
      const callbacks = [...frames.values()]
      frames.clear()
      callbacks.forEach((callback) => callback())
      await flushTour()
    }
    expect(title()).toBe('create')
    expect(targets[1].scrollIntoView).toHaveBeenCalled()

    button('next').click()
    await flushTour()
    expect(frames.size).toBeGreaterThan(0)
    button('skip').click()
    await flushTour()
    expect(frames.size).toBe(0)
    expect(wrapper.emitted('close')).toEqual([['dismissed']])
  })
})
