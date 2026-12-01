import crypto from 'crypto'
import { fail } from '../../../core/errors.js'

const ROLE_NAMES = new Map([
  [0, 'admin'],
  [1, 'evaluator'],
  [2, 'guest'],
  [3, 'observator'],
  [4, 'manager'],
  [5, 'user'],
])

/**
 * @param {string} studyId
 * @param {string} uid
 * @returns {string}
 */
function sessionIdFor(studyId, uid) {
  const secret = process.env.LOG_ACTOR_HASH_SALT
  if (!secret) fail('internal', 'Logging service is unavailable')
  return crypto
    .createHash('sha256')
    .update(`${secret}:${studyId}:${uid}`)
    .digest('hex')
}

/**
 * @param {string} sessionId
 * @param {string} requestId
 * @returns {string}
 */
function documentIdFor(sessionId, requestId) {
  return crypto
    .createHash('sha256')
    .update(`${sessionId}:${requestId}`)
    .digest('hex')
}

/**
 * Writes BROWSER_SIGNAL_CAPTURE_ATTACHED as a logging-service event.
 * Does not consume the client event budget.
 *
 * @param {object} params
 * @param {FirebaseFirestore.Firestore} params.db
 * @param {{ serverTimestamp: Function }} params.FieldValue
 * @param {object} params.study
 * @param {string} params.studyId
 * @param {string} params.uid
 * @param {object} params.details
 * @param {string} params.requestId
 * @returns {Promise<'accepted'|'duplicate'>}
 */
export async function writeCaptureLogEvent({
  db,
  FieldValue,
  study,
  studyId,
  uid,
  details,
  requestId,
}) {
  const sessionId = sessionIdFor(studyId, uid)
  const studyRef = db.collection('tests').doc(studyId)
  const sessionRef = studyRef.collection('studySessions').doc(sessionId)
  const metaRef = studyRef.collection('loggingMeta').doc('state')
  const eventRef = studyRef
    .collection('logs')
    .doc(documentIdFor(sessionId, requestId))

  return db.runTransaction(async (transaction) => {
    const [sessionSnap, metaSnap, eventSnap, userSnap] = await Promise.all([
      transaction.get(sessionRef),
      transaction.get(metaRef),
      transaction.get(eventRef),
      transaction.get(db.collection('users').doc(uid)),
    ])

    if (eventSnap.exists) return 'duplicate'

    const now = FieldValue.serverTimestamp()
    let participantLabel
    if (sessionSnap.exists) {
      participantLabel = sessionSnap.data().participantLabel
    } else {
      const number = metaSnap.exists
        ? metaSnap.data().nextParticipantNumber
        : 1
      participantLabel = `P-${String(number).padStart(3, '0')}`
      transaction.set(metaRef, { nextParticipantNumber: number + 1 })
      transaction.set(sessionRef, {
        participantLabel,
        createdAt: now,
        clientEventCount: 0,
      })
    }

    const isSuperAdmin =
      userSnap.exists && userSnap.data()?.accessLevel === 0
    let actorRole = null
    if (isSuperAdmin || study?.testAdmin?.userDocId === uid) {
      actorRole = 'admin'
    } else {
      actorRole = ROLE_NAMES.get(study?.studyRoleMap?.[uid]) || null
    }

    transaction.create(eventRef, {
      eventId: `BROWSER_SIGNAL_CAPTURE_ATTACHED:${requestId}`,
      sessionId,
      participantLabel,
      ...(actorRole ? { actorRole } : {}),
      eventType: 'BROWSER_SIGNAL_CAPTURE_ATTACHED',
      layer: 'methodological',
      level: details.outcome === 'failed' ? 'warning' : 'info',
      source: 'logging-service',
      message: 'Browser signal capture attached',
      occurredAt: now,
      receivedAt: now,
      details: {
        taskRef: details.taskRef,
        outcome: details.outcome,
        ...(Number.isFinite(details.eventCount)
          ? { eventCount: details.eventCount }
          : {}),
        ...(Number.isFinite(details.byteSize)
          ? { byteSize: details.byteSize }
          : {}),
      },
    })
    return 'accepted'
  })
}
