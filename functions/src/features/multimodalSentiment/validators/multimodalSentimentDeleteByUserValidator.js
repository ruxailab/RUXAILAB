/**
 * Request validator document for multimodalSentimentDeleteByUser.
 */
export const multimodalSentimentDeleteByUserValidator = {
  answersDocId: { type: 'string', required: true },
  userDocId: { type: 'string', required: true },
  studyId: { type: 'string', required: false },
}
