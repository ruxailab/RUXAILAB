import { FirebaseFunctionsController } from '@/app/plugins/firebase/FirebaseFunctionsService'
import { localizeAgentError } from './localizeAgentError'

export default class AgentModelProvider {
  static async listModels() {
    const response =
      await FirebaseFunctionsController.callHttpsCallableFunction(
        'listAgentModels',
      ).catch((error) => {
        throw localizeAgentError(error)
      })
    return response.data.models || []
  }
}
