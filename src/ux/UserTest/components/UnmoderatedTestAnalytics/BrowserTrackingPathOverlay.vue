<template>
  <canvas ref="canvas" class="path-overlay-canvas" />
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch, nextTick } from 'vue'

const props = defineProps({
  videoRef: { type: Object, default: null },
  points: { type: Array, default: () => [] },
  currentTime: { type: Number, default: 0 },
  isPlaying: { type: Boolean, default: false },
})

const canvas = ref(null)
let ctx = null
let sorted = []
let resizeObs = null
let rafId = null

function lerp(a, b, t) {
  return a + (b - a) * t
}

function playbackMs() {
  const video = props.videoRef
  const timeInSeconds =
    video && !video.paused ? video.currentTime : props.currentTime
  return Math.max(0, timeInSeconds * 1000)
}

function visibleCount(currentMs) {
  let end = 0
  while (end < sorted.length && sorted[end].tMs <= currentMs) {
    end += 1
  }
  return end
}

function pointerAt(currentMs) {
  if (!sorted.length) return null
  let i = 0
  while (i < sorted.length - 1 && sorted[i + 1].tMs <= currentMs) {
    i += 1
  }
  const a = sorted[i]
  const b = sorted[i + 1] || a
  if (b.tMs <= a.tMs) return { x: a.x, y: a.y }
  const t = Math.max(0, Math.min(1, (currentMs - a.tMs) / (b.tMs - a.tMs)))
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }
}

function renderFrame() {
  if (!ctx || !canvas.value) return

  const W = canvas.value.width
  const H = canvas.value.height
  if (W < 2 || H < 2) return

  ctx.clearRect(0, 0, W, H)
  if (!sorted.length) return

  const currentMs = playbackMs()
  const end = visibleCount(currentMs)
  const visible = sorted.slice(0, end)

  if (visible.length > 1) {
    ctx.lineWidth = 2
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.strokeStyle = 'rgba(33, 150, 243, 0.75)'
    ctx.beginPath()
    ctx.moveTo(visible[0].x * W, visible[0].y * H)
    for (let i = 1; i < visible.length; i += 1) {
      const point = visible[i]
      ctx.lineTo(point.x * W, point.y * H)
    }
    ctx.stroke()
  }

  for (const point of visible) {
    if (point.type !== 'click') continue
    const px = point.x * W
    const py = point.y * H
    ctx.beginPath()
    ctx.arc(px, py, 7, 0, 2 * Math.PI)
    ctx.fillStyle = 'rgba(251, 92, 108, 0.9)'
    ctx.fill()
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 1.5
    ctx.stroke()
  }

  const head = pointerAt(currentMs)
  if (head && currentMs > 0) {
    const hx = head.x * W
    const hy = head.y * H
    ctx.beginPath()
    ctx.arc(hx, hy, 6, 0, 2 * Math.PI)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(33, 150, 243, 1)'
    ctx.lineWidth = 2
    ctx.stroke()
  }
}

function startAnimationLoop() {
  if (rafId) return
  const loop = () => {
    renderFrame()
    const video = props.videoRef
    if (props.isPlaying || (video && !video.paused)) {
      rafId = requestAnimationFrame(loop)
    } else {
      rafId = null
    }
  }
  rafId = requestAnimationFrame(loop)
}

function stopAnimationLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
}

async function resizeCanvas() {
  await nextTick()
  const video = props.videoRef
  if (!video || !canvas.value) return

  const rect = video.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1
  canvas.value.style.width = `${rect.width}px`
  canvas.value.style.height = `${rect.height}px`
  canvas.value.width = Math.round(rect.width * dpr)
  canvas.value.height = Math.round(rect.height * dpr)

  ctx = canvas.value.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  renderFrame()
}

function attachResizeObserver() {
  const video = props.videoRef
  if (!video || typeof ResizeObserver === 'undefined') return
  resizeObs?.disconnect()
  resizeObs = new ResizeObserver(resizeCanvas)
  resizeObs.observe(video.parentElement || video)
}

onMounted(() => {
  ctx = canvas.value?.getContext ? canvas.value.getContext('2d') : null
  attachResizeObserver()
  window.addEventListener('resize', resizeCanvas)
  resizeCanvas()
  if (props.isPlaying) startAnimationLoop()
  else renderFrame()
})

onBeforeUnmount(() => {
  stopAnimationLoop()
  window.removeEventListener('resize', resizeCanvas)
  resizeObs?.disconnect()
})

watch(
  () => props.points,
  (val) => {
    sorted = Array.isArray(val) ? [...val].sort((a, b) => a.tMs - b.tMs) : []
    renderFrame()
  },
  { immediate: true, deep: true },
)

watch(
  () => props.videoRef,
  () => {
    attachResizeObserver()
    resizeCanvas()
  },
  { immediate: true },
)

watch(
  () => props.currentTime,
  () => {
    if (!props.isPlaying) renderFrame()
  },
)

watch(
  () => props.isPlaying,
  (playing) => {
    if (playing) startAnimationLoop()
    else {
      stopAnimationLoop()
      renderFrame()
    }
  },
  { immediate: true },
)
</script>

<style scoped>
.path-overlay-canvas {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
  z-index: 6;
}
</style>