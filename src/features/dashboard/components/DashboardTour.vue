<template>
  <Teleport to="body">
    <div
      ref="overlay"
      class="dashboard-tour"
      :class="{ 'dashboard-tour--waiting': !targetRect }"
      :data-direction="stepDirection"
    >
      <div
        v-if="targetRect"
        class="dashboard-tour__highlight"
        :style="highlightStyle"
      />
      <dialog
        ref="panel"
        class="dashboard-tour__panel"
        open
        aria-modal="true"
        aria-labelledby="dashboard-tour-title"
        aria-describedby="dashboard-tour-description"
        :style="panelStyle"
      >
        <p class="dashboard-tour__progress" aria-live="polite">
          {{
            t('Dashboard.tour.progress', {
              current: stepNumber,
              total: steps.length,
            })
          }}
          <span
            v-if="stepIndex >= 0"
            aria-hidden="true"
            class="dashboard-tour__track"
            :style="{ '--progress': stepNumber / steps.length }"
          />
        </p>
        <div
          :key="stepIndex"
          ref="stepContent"
          class="dashboard-tour__step"
          :style="stepStyle"
          @animationend.self="onStepAnimationEnd"
          @animationcancel.self="onStepAnimationEnd"
        >
          <h2 id="dashboard-tour-title" ref="heading" tabindex="-1">
            {{ currentStep?.title }}
          </h2>
          <p
            id="dashboard-tour-description"
            class="dashboard-tour__description"
          >
            {{ currentStep?.description }}
          </p>
        </div>
        <p class="dashboard-tour__hint">
          {{ t('Dashboard.tour.keyboardHint') }}
        </p>
        <div class="dashboard-tour__actions">
          <button
            type="button"
            class="dashboard-tour__button"
            data-tour-action="skip"
            @click="close('dismissed')"
          >
            {{ t('Dashboard.tour.skip') }}
          </button>
          <div class="dashboard-tour__navigation">
            <button
              type="button"
              class="dashboard-tour__button"
              data-tour-action="back"
              :disabled="busy || !history.length"
              @click="back"
            >
              {{ t('Dashboard.tour.back') }}
            </button>
            <button
              type="button"
              class="dashboard-tour__button dashboard-tour__button--primary"
              data-tour-action="next"
              :disabled="busy"
              @click="next"
            >
              {{
                t(isLastStep ? 'Dashboard.tour.finish' : 'Dashboard.tour.next')
              }}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps({
  steps: { type: Array, required: true },
  prepareStep: { type: Function, default: async () => {} },
  restoreFocus: { type: Object, default: null },
})
const emit = defineEmits(['close'])
const { t } = useI18n()

const overlay = ref(null)
const panel = ref(null)
const stepContent = ref(null)
const heading = ref(null)
const stepIndex = ref(-1)
const stepNumber = computed(() => Math.max(1, stepIndex.value + 1))
const stepDirection = ref(null)
const stepStyle = ref(null)
const history = ref([])
const busy = ref(false)
const targetRect = ref(null)
const panelStyle = ref({})
const currentStep = computed(
  () => props.steps[stepIndex.value] || props.steps[0],
)
const isLastStep = computed(() => stepIndex.value === props.steps.length - 1)
const highlightStyle = computed(() => ({
  left: `${targetRect.value.left - 4}px`,
  top: `${targetRect.value.top - 4}px`,
  width: `${targetRect.value.width + 8}px`,
  height: `${targetRect.value.height + 8}px`,
}))

let active = false
let closed = false
let target = null
let originalFocus = null
let resizeObserver = null
let updateFrame = null
let focusRestored = false
const pendingFrames = new Map()
const backgroundElements = []

function nextFrame() {
  return new Promise((resolve) => {
    const frame = window.requestAnimationFrame(() => {
      pendingFrames.delete(frame)
      resolve()
    })
    pendingFrames.set(frame, resolve)
  })
}

function isVisible(element) {
  if (!element?.isConnected) return false
  for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
    const style = window.getComputedStyle(ancestor)
    if (
      ancestor.hidden ||
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      style.opacity === '0'
    )
      return false
  }
  const rect = element.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0
}

function intersectsViewport(rect) {
  return (
    rect.bottom > 0 &&
    rect.right > 0 &&
    rect.top < window.innerHeight &&
    rect.left < window.innerWidth
  )
}

// Count rendered frames: timers can advance while a throttled browser has not
// painted the drawer's opening transition yet.
async function settleLayout(element) {
  for (let attempt = 0; attempt < 25 && active && !closed; attempt += 1) {
    await nextFrame()
    let animating = false
    for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
      if (
        ancestor
          .getAnimations?.()
          .some((animation) => animation.playState === 'running')
      ) {
        animating = true
        break
      }
    }
    if (!element.isConnected || (!animating && isVisible(element))) return
  }
}

async function prepareTarget(index) {
  const step = props.steps[index]
  try {
    await props.prepareStep(step)
    await nextTick()
    if (!active || closed) return null
    const element = document.querySelector(step.target)
    if (!element?.isConnected) return null
    await settleLayout(element)
    if (!active || closed || !isVisible(element)) return null
    element.scrollIntoView?.({
      block: 'nearest',
      inline: 'nearest',
      behavior: 'instant',
    })
    await nextFrame()
    if (!active || closed || !isVisible(element)) return null
    return intersectsViewport(element.getBoundingClientRect()) ? element : null
  } catch {
    // An unavailable target should never prevent leaving or continuing the tour.
    return null
  }
}

function positionPanel() {
  if (!active || closed) return
  const margin = 16
  const gap = 16
  const width = Math.min(360, window.innerWidth - margin * 2)
  const height = Math.min(
    panel.value?.getBoundingClientRect().height || 280,
    window.innerHeight - margin * 2,
  )
  const rect = isVisible(target) ? target.getBoundingClientRect() : null
  targetRect.value = rect && intersectsViewport(rect) ? rect : null
  let left = (window.innerWidth - width) / 2
  let top = (window.innerHeight - height) / 2

  if (targetRect.value) {
    left = rect.left
    if (rect.right + gap + width <= window.innerWidth - margin) {
      left = rect.right + gap
      top = rect.top
    } else if (rect.bottom + gap + height <= window.innerHeight - margin) {
      top = rect.bottom + gap
    } else if (rect.top - gap - height >= margin) {
      top = rect.top - gap - height
    } else if (rect.left - gap - width >= margin) {
      left = rect.left - gap - width
      top = rect.top
    } else {
      top =
        rect.top > window.innerHeight / 2
          ? margin
          : window.innerHeight - height - margin
    }
  }

  panelStyle.value = {
    width: `${width}px`,
    left: `${Math.max(margin, Math.min(left, window.innerWidth - width - margin))}px`,
    top: `${Math.max(margin, Math.min(top, window.innerHeight - height - margin))}px`,
  }
}

function schedulePosition() {
  // Don't reposition the panel at intermediate heights reported by ResizeObserver.
  if (!active || closed || stepDirection.value || updateFrame !== null) return
  updateFrame = window.requestAnimationFrame(() => {
    updateFrame = null
    positionPanel()
  })
}

function syncViewport() {
  // Keep the spotlight attached to the target during scroll and resize.
  stepDirection.value = null
  stepStyle.value = null
  schedulePosition()
}

function onStepAnimationEnd(event) {
  // Rapid navigation can cancel a previous step after the new one has started.
  if (event.target === stepContent.value) syncViewport()
}

async function onResize() {
  syncViewport()
  await nextTick()
  if (target) await settleLayout(target)
  positionPanel()
}

async function showStep(index, element) {
  target = element
  let previousHeight
  if (
    stepIndex.value >= 0 &&
    index !== stepIndex.value &&
    !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ) {
    previousHeight = stepContent.value.getBoundingClientRect().height
    stepDirection.value = index < stepIndex.value ? 'backward' : 'forward'
  } else {
    stepDirection.value = null
  }
  // Measure the new step at its natural height before animating between sizes.
  stepStyle.value = null
  stepIndex.value = index
  busy.value = false
  resizeObserver?.disconnect()
  resizeObserver?.observe(element)
  if (panel.value) resizeObserver?.observe(panel.value)
  await nextTick()
  if (!active || closed) return
  positionPanel()
  if (stepDirection.value) {
    stepStyle.value = {
      '--from-height': `${previousHeight}px`,
      '--to-height': `${stepContent.value.getBoundingClientRect().height}px`,
    }
  }
  heading.value?.focus({ preventScroll: true })
}

async function next() {
  if (!active || closed || busy.value) return
  busy.value = true
  for (
    let index = stepIndex.value + 1;
    index < props.steps.length;
    index += 1
  ) {
    const element = await prepareTarget(index)
    if (!active || closed) return
    if (element) {
      if (stepIndex.value >= 0) history.value.push(stepIndex.value)
      await showStep(index, element)
      return
    }
  }
  close(stepIndex.value < 0 ? 'dismissed' : 'completed')
}

async function back() {
  if (busy.value || !history.value.length || closed) return
  busy.value = true
  while (history.value.length) {
    const index = history.value.pop()
    const element = await prepareTarget(index)
    if (!active || closed) return
    if (element) {
      await showStep(index, element)
      return
    }
  }
  // Previously visible steps may disappear while the tour is open.
  const element = await prepareTarget(stepIndex.value)
  if (!active || closed) return
  if (element) await showStep(stepIndex.value, element)
  else close('dismissed')
}

function close(status) {
  if (closed) return
  closed = true
  emit('close', status)
  cleanup()
}

function onKeydown(event) {
  if (event.altKey || event.ctrlKey || event.metaKey) return
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    close('dismissed')
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    void next()
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault()
    void back()
  } else if (event.key === 'Tab') {
    const buttons = [...panel.value.querySelectorAll('button:not(:disabled)')]
    const first = buttons[0]
    const last = buttons.at(-1)
    const focused = document.activeElement
    if (event.shiftKey && (!buttons.includes(focused) || focused === first)) {
      event.preventDefault()
      last?.focus()
    } else if (
      !event.shiftKey &&
      (!buttons.includes(focused) || focused === last)
    ) {
      event.preventDefault()
      first?.focus()
    }
  }
}

function containFocus(event) {
  if (active && !closed && !panel.value?.contains(event.target))
    heading.value?.focus({ preventScroll: true })
}

function cleanup() {
  active = false
  window.removeEventListener('resize', onResize)
  window.removeEventListener('scroll', syncViewport, true)
  document.removeEventListener('keydown', onKeydown, true)
  document.removeEventListener('focusin', containFocus)
  resizeObserver?.disconnect()
  if (updateFrame !== null) window.cancelAnimationFrame(updateFrame)
  updateFrame = null
  for (const [frame, resolve] of pendingFrames) {
    window.cancelAnimationFrame(frame)
    resolve()
  }
  pendingFrames.clear()
  for (const [element, inert] of backgroundElements.splice(0)) {
    if (inert === null) element.removeAttribute('inert')
    else element.setAttribute('inert', inert)
  }
  if (!focusRestored) {
    focusRestored = true
    const focusTarget = props.restoreFocus?.isConnected
      ? props.restoreFocus
      : originalFocus
    // The parent may enable the restart button when it receives the close event.
    nextTick(() => {
      if (focusTarget?.isConnected) focusTarget.focus({ preventScroll: true })
    })
    originalFocus = null
  }
}

watch(
  () => currentStep.value?.description,
  () => void nextTick(schedulePosition),
)

onMounted(() => {
  active = true
  originalFocus = document.activeElement
  for (const element of document.body.children) {
    if (element !== overlay.value && !element.contains(overlay.value)) {
      backgroundElements.push([element, element.getAttribute('inert')])
      element.setAttribute('inert', '')
    }
  }
  if (typeof ResizeObserver !== 'undefined')
    resizeObserver = new ResizeObserver(schedulePosition)
  window.addEventListener('resize', onResize)
  window.addEventListener('scroll', syncViewport, true)
  document.addEventListener('keydown', onKeydown, true)
  document.addEventListener('focusin', containFocus)
  positionPanel()
  heading.value?.focus({ preventScroll: true })
  void next()
})

onBeforeUnmount(cleanup)
</script>

<style scoped>
.dashboard-tour {
  --tour-accent: #ff5c6d;
  position: fixed;
  inset: 0;
  z-index: 2500;
}

.dashboard-tour--waiting {
  background: rgba(0, 15, 30, 0.6);
}

.dashboard-tour__highlight,
.dashboard-tour__panel {
  position: fixed;
  transition: none;
}

.dashboard-tour__highlight {
  border: 3px solid var(--tour-accent);
  border-radius: 10px;
  box-shadow: 0 0 0 9999px rgba(0, 15, 30, 0.6);
  pointer-events: none;
}

.dashboard-tour__panel {
  max-height: calc(100dvh - 32px);
  overflow-y: auto;
  padding: 24px;
  border: 1px solid rgba(0, 33, 63, 0.1);
  border-radius: 16px;
  background: #fff;
  color: #1f2937;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.24);
}

.dashboard-tour__progress {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
  color: #4b5563;
  font-size: 0.8rem;
  font-weight: 600;
}

.dashboard-tour__track {
  flex: 1;
  height: 4px;
  border-radius: 4px;
  background: #e8edf2;
}

.dashboard-tour__track::before {
  content: '';
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--tour-accent);
  transform: scaleX(var(--progress));
  transform-origin: left;
}

.dashboard-tour__panel h2 {
  margin-bottom: 12px;
  font-size: 1.3rem;
  line-height: 1.35;
}

.dashboard-tour__panel h2:focus {
  outline: none;
}

.dashboard-tour__description {
  line-height: 1.6;
}

.dashboard-tour__hint {
  margin-top: 16px;
  color: #4b5563;
  font-size: 0.75rem;
}

.dashboard-tour__actions,
.dashboard-tour__navigation {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.dashboard-tour__actions {
  justify-content: space-between;
  margin-top: 20px;
}

.dashboard-tour__button {
  min-height: 44px;
  padding: 8px 12px;
  border: none;
  border-radius: 8px;
  color: #00213f;
  font: inherit;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
}

.dashboard-tour__button:hover:not(:disabled) {
  background: #eef2f6;
}

.dashboard-tour__button:focus-visible {
  outline: 3px solid #f97316;
  outline-offset: 2px;
}

.dashboard-tour__button:disabled {
  opacity: 0.45;
  cursor: default;
}

.dashboard-tour__button--primary,
.dashboard-tour__button--primary:hover:not(:disabled) {
  background: #00213f;
  color: #fff;
}

@media (max-width: 400px) {
  .dashboard-tour__panel {
    padding: 16px;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .dashboard-tour {
    --tour-duration: 280ms;
    --tour-easing: cubic-bezier(0.4, 0, 0.2, 1);
    --tour-step-offset: 12px;
  }

  .dashboard-tour[data-direction='backward'] {
    --tour-step-offset: -12px;
  }

  .dashboard-tour[data-direction] .dashboard-tour__highlight,
  .dashboard-tour[data-direction] .dashboard-tour__panel {
    transition-property: left, top, width, height;
    transition-duration: var(--tour-duration);
    transition-timing-function: var(--tour-easing);
  }

  .dashboard-tour__track::before {
    transition: transform var(--tour-duration) var(--tour-easing);
  }

  .dashboard-tour[data-direction] .dashboard-tour__step {
    overflow: clip;
    animation: tour-step-in var(--tour-duration) var(--tour-easing);
  }

  @keyframes tour-step-in {
    from {
      height: var(--from-height);
      opacity: 0;
      transform: translateX(var(--tour-step-offset));
    }
    to {
      height: var(--to-height);
    }
  }
}
</style>
