import { config } from '@vue/test-utils'
import safeHtml from '@/shared/directives/safeHtml'

window.scrollTo = jest.fn()

HTMLCanvasElement.prototype.getContext = jest.fn(() => ({
  canvas: document.createElement('canvas'),
  fillRect: jest.fn(),
  clearRect: jest.fn(),
  getImageData: jest.fn(() => ({ data: [] })),
  putImageData: jest.fn(),
  createImageData: jest.fn(() => ({ data: [] })),
  setTransform: jest.fn(),
  drawImage: jest.fn(),
  save: jest.fn(),
  restore: jest.fn(),
  beginPath: jest.fn(),
  moveTo: jest.fn(),
  lineTo: jest.fn(),
  closePath: jest.fn(),
  stroke: jest.fn(),
  fill: jest.fn(),
  measureText: jest.fn(() => ({ width: 0 })),
  transform: jest.fn(),
  translate: jest.fn(),
  scale: jest.fn(),
  rotate: jest.fn(),
  arc: jest.fn(),
  fillText: jest.fn(),
  strokeText: jest.fn(),
}))

config.global.directives = {
  ...(config.global.directives || {}),
  'safe-html': safeHtml,
}

const isVuetifyResolveWarning = (msg) =>
  typeof msg === 'string' &&
  /Failed to resolve component: v-/i.test(msg)

config.global.config.warnHandler = (msg, instance, trace) => {
  if (isVuetifyResolveWarning(msg)) return

  const warnArgs = [`[Vue warn]: ${msg}`]
  if (trace) {
    warnArgs.push(`\n`, trace)
  }
  console.warn(...warnArgs)
}
