import { db } from '@/app/plugins/firebase'
import { doc, onSnapshot } from 'firebase/firestore'

const SUMMARY_DOC_ID = 'transcriptionSummary'

/**
 * Analytics document id of a study summary (no userDocId) or a participant summary.
 *
 * @param {string|null} [userDocId]
 * @returns {string}
 */
export const transcriptionSummaryDocId = (userDocId = null) =>
  userDocId ? `${SUMMARY_DOC_ID}__${userDocId}` : SUMMARY_DOC_ID

/**
 * Listen to the stored AI summary for a study or one participant.
 * The callback receives null while no summary exists.
 *
 * @param {object} params
 * @param {string} params.answersDocId
 * @param {string|null} [params.userDocId]
 * @param {(summary: object|null) => void} onChange
 * @param {(error: Error) => void} [onError]
 * @returns {() => void}
 */
export function watchTranscriptionSummary(
  { answersDocId, userDocId = null },
  onChange,
  onError,
) {
  const ref = doc(
    db,
    'answers',
    String(answersDocId),
    'analytics',
    transcriptionSummaryDocId(userDocId),
  )

  return onSnapshot(
    ref,
    (snap) => onChange(snap.exists() ? snap.data() : null),
    onError,
  )
}
