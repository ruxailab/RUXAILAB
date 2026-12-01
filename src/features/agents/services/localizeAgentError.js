import i18n from '@/app/plugins/i18n'

export const localizeAgentError = (error) => {
  const details = error?.details
  const reason = details?.reason
  if (typeof reason !== 'string') return error
  const key = `heuristicAgents.errors.${reason}`
  if (i18n.global.te(key, 'en')) {
    error.message = i18n.global.t(key, details)
  }
  return error
}
