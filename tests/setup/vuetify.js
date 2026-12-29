import { config } from '@vue/test-utils'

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
