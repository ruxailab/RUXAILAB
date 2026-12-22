export const mintBrowserSignalTokenValidator = {
  studyId: { type: 'string', required: true },
  answerId: { type: 'string', required: true },
  taskIndex: { type: 'number', required: true },
  taskId: { type: ['string', 'number'], required: false },
}

/**
 * Request validator document for browserSignalDeleteByUser.
 */
export const browserSignalDeleteByUserValidator = {
  answersDocId: { type: 'string', required: true },
  userDocId: { type: 'string', required: true },
  studyId: { type: 'string', required: false },
}

/**
 * Request validator document for getBrowserSignals.
 */
export const getBrowserSignalsValidator = {
  answersDocId: { type: 'string', required: true },
  userDocId: { type: 'string', required: true },
  taskIndex: { type: 'number', required: true },
  studyId: { type: 'string', required: false },
}
