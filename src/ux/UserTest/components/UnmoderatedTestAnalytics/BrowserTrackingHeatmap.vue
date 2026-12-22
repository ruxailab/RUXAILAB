<template>
  <div class="browser-heatmap" :class="{ overlay }">
    <v-progress-circular
      v-if="loading"
      class="heatmap-loader"
      indeterminate
      color="primary"
      size="40"
    />
    <canvas v-show="!loading" ref="canvas" class="heatmap-canvas" />
    <div
      v-if="!overlay && !loading"
      class="heatmap-viewport-label text-caption"
    >
      {{ $t('analytics.browserTracking.viewport') }}: {{ viewport.w }} /
      {{ viewport.h }}
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  points: { type: Array, default: () => [] },
  viewport: { type: Object, default: () => ({ w: 1280, h: 720 }) },
  overlay: { type: Boolean, default: false },
  loading: { type: Boolean, default: false },
})

const canvas = ref(null)
let resizeObserver = null

const viewport = computed(() => ({
  w: Number(props.viewport?.w) > 0 ? Number(props.viewport.w) : 1280,
  h: Number(props.viewport?.h) > 0 ? Number(props.viewport.h) : 720,
}))

function drawPoint(ctx, x, y, type, W, H) {
  const px = Math.min(W, Math.max(0, x * W))
  const py = Math.min(H, Math.max(0, y * H))
  const radius = type === 'click' ? 26 : 18
  const gradient = ctx.createRadialGradient(px, py, 0, px, py, radius)
  if (type === 'click') {
    gradient.addColorStop(0, 'rgba(255,60,80,0.95)')
    gradient.addColorStop(0.4, 'rgba(255,140,0,0.45)')
    gradient.addColorStop(1, 'rgba(255,200,0,0)')
  } else {
    gradient.addColorStop(0, 'rgba(33,150,243,0.55)')
    gradient.addColorStop(0.5, 'rgba(33,150,243,0.18)')
    gradient.addColorStop(1, 'rgba(33,150,243,0)')
  }
  ctx.fillStyle = gradient
  ctx.beginPath()
  ctx.arc(px, py, radius, 0, 2 * Math.PI)
  ctx.fill()
}

async function render() {
  if (props.loading) return
  await nextTick()
  const el = canvas.value
  if (!el) return

  const rect = el.getBoundingClientRect()
  const width = rect.width || el.clientWidth || 0
  const height = rect.height || el.clientHeight || 0
  if (width < 2 || height < 2) return

  const dpr = window.devicePixelRatio || 1
  el.width = Math.round(width * dpr)
  el.height = Math.round(height * dpr)
  const ctx = el.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)

  const points = props.points
  const step = Math.max(1, Math.floor(points.length / 600))
  for (let i = 0; i < points.length; i += step) {
    const point = points[i]
    drawPoint(ctx, point.x, point.y, point.type, width, height)
  }
}

function observeResize() {
  if (typeof ResizeObserver === 'undefined' || !canvas.value?.parentElement) {
    return
  }
  resizeObserver?.disconnect()
  resizeObserver = new ResizeObserver(() => {
    render()
  })
  resizeObserver.observe(canvas.value.parentElement)
}

watch(
  () => [props.points, props.loading, props.viewport],
  render,
  { deep: true },
)

onMounted(() => {
  render()
  observeResize()
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  resizeObserver = null
})
</script>

<style scoped>
.browser-heatmap {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.browser-heatmap.overlay {
  z-index: 5;
}

.heatmap-canvas {
  width: 100%;
  height: 100%;
  display: block;
}

.heatmap-loader {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 6;
}

.heatmap-viewport-label {
  position: absolute;
  bottom: 6px;
  right: 8px;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  padding: 2px 6px;
  border-radius: 4px;
  z-index: 6;
}
</style>