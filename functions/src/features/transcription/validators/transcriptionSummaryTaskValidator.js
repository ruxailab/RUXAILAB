/**
 * Request validator document for transcriptionSummaryTask.
 * Without userDocId the whole study is summarised.
 */
export const transcriptionSummaryTaskValidator = {
  answersDocId: { type: 'string', required: true },
  studyId: { type: 'string', required: false },
  userDocId: { type: 'string', required: false },
  locale: { type: 'string', required: false },
}
