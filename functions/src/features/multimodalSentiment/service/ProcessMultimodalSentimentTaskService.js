/**
 * Runs Architecture B analysis for a queued job.
 */
export class ProcessMultimodalSentimentTaskService {
  /**
   * @param {object} deps
   * @param {import('./AnalyzeMultimodalSentimentTaskService.js').AnalyzeMultimodalSentimentTaskService} deps.analyzeService
   */
  constructor({ analyzeService }) {
    this.analyzeService = analyzeService
  }

  /**
   * @param {object} params
   * @param {string} params.uid
   * @param {object} params.input
   * @returns {Promise<object>}
   */
  async execute({ uid, input }) {
    return this.analyzeService.execute({ uid, input })
  }
}
