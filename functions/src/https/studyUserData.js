import { admin, functions } from '../core/firebase/f.firebase.js'
import { resolveStudyRole, ROLE } from '../shared/auth/studyAccess.js'
import InviteUtils from '../utils/inviteUtils.js'

const error = (code, message) =>
  new functions.https.HttpsError(code, message)

const getData = (request) => request?.data || request || {}

const validDocumentId = (value) =>
  typeof value === 'string' &&
  value.length > 0 &&
  !value.includes('/') &&
  value !== '.' &&
  value !== '..'

const isRecord = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

const requireStudyAdmin = ({ study, uid, actor }) => {
  const isSuperAdmin = actor?.accessLevel === 0
  if (resolveStudyRole(study, uid, isSuperAdmin) !== ROLE.ADMIN) {
    throw error('permission-denied', 'Study administration is required')
  }
}

export const updateStudyMemberAnswer = functions.onCall({
  handler: async (request) => {
    const uid = request?.auth?.uid
    if (!uid) throw error('unauthenticated', 'Authentication is required')

    const { studyId, targetUserId, data } = getData(request)
    if (!validDocumentId(studyId) || !validDocumentId(targetUserId)) {
      throw error('invalid-argument', 'Valid studyId and targetUserId are required')
    }
    if (!isRecord(data)) {
      throw error('invalid-argument', 'Answer update data must be an object')
    }

    const db = admin.firestore()
    const studyRef = db.collection('tests').doc(studyId)
    const actorRef = db.collection('users').doc(uid)
    const targetRef = db.collection('users').doc(targetUserId)

    return db.runTransaction(async (transaction) => {
      const [studySnap, actorSnap, targetSnap] = await transaction.getAll(
        studyRef,
        actorRef,
        targetRef,
      )
      if (!studySnap.exists) throw error('not-found', 'Study not found')
      requireStudyAdmin({
        study: studySnap.data(),
        uid,
        actor: actorSnap.exists ? actorSnap.data() : null,
      })
      if (!targetSnap.exists) return { status: 'unchanged' }

      const user = targetSnap.data()
      const myAnswers = isRecord(user.myAnswers) ? { ...user.myAnswers } : {}
      const currentAnswer = myAnswers[studyId]
      if (!isRecord(currentAnswer)) return { status: 'unchanged' }

      myAnswers[studyId] = { ...currentAnswer, ...data }
      transaction.update(targetRef, { myAnswers })

      return { status: 'updated' }
    })
  },
})

export const getAccessibilityAssessmentUsers = functions.onCall({
  handler: async (request) => {
    const uid = request?.auth?.uid
    if (!uid) throw error('unauthenticated', 'Authentication is required')

    const { studyId } = getData(request)
    if (!validDocumentId(studyId)) {
      throw error('invalid-argument', 'A valid studyId is required')
    }

    const db = admin.firestore()
    const studyRef = db.collection('tests').doc(studyId)
    const [studySnap, actorSnap] = await Promise.all([
      studyRef.get(),
      db.collection('users').doc(uid).get(),
    ])
    if (!studySnap.exists) throw error('not-found', 'Study not found')
    const study = studySnap.data()
    requireStudyAdmin({
      study,
      uid,
      actor: actorSnap.exists ? actorSnap.data() : null,
    })

    const assessments = await db
      .collection('assessments')
      .where('testId', '==', studyId)
      .get()
    const participants = await studyRef.collection('participants').get()
    const studyMemberIds = new Set([
      ...Object.keys(isRecord(study.studyRoleMap) ? study.studyRoleMap : {}),
      study.testAdmin?.userDocId,
      ...(study.cooperators || [])
        .filter((member) => InviteUtils.isAccepted(member))
        .map((member) => member.userDocId),
      ...participants.docs
        .map((participant) => participant.data())
        .filter((participant) => InviteUtils.isAccepted(participant))
        .map((participant) => participant.userDocId),
    ].filter(validDocumentId))
    const userIds = [
      ...new Set(
        assessments.docs
          .map((document) => document.data()?.userId)
          .filter((userId) => validDocumentId(userId) && studyMemberIds.has(userId)),
      ),
    ]
    const users = await Promise.all(
      userIds.map((userId) => db.collection('users').doc(userId).get()),
    )

    return {
      users: users
        .filter((user) => user.exists)
        .map((user) => ({ id: user.id, email: user.data()?.email || '' })),
    }
  },
})

export const deleteStudyWithCleanup = functions.onCall({
  handler: async (request) => {
    const uid = request?.auth?.uid
    if (!uid) throw error('unauthenticated', 'Authentication is required')

    const { studyId } = getData(request)
    if (!validDocumentId(studyId)) {
      throw error('invalid-argument', 'A valid studyId is required')
    }

    const db = admin.firestore()
    const studyRef = db.collection('tests').doc(studyId)
    const actorRef = db.collection('users').doc(uid)

    return db.runTransaction(async (transaction) => {
      const [studySnap, actorSnap] = await transaction.getAll(
        studyRef,
        actorRef,
      )
      if (!studySnap.exists) throw error('not-found', 'Study not found')
      const study = studySnap.data()
      requireStudyAdmin({
        study,
        uid,
        actor: actorSnap.exists ? actorSnap.data() : null,
      })

      const userIds = new Set([
        study.testAdmin?.userDocId,
        ...(Array.isArray(study.cooperators)
          ? study.cooperators.map((cooperator) => cooperator?.userDocId)
          : []),
      ].filter(validDocumentId))
      if (userIds.size > 499) {
        throw error(
          'resource-exhausted',
          'Study has too many users to delete in one operation',
        )
      }

      const userRefs = [...userIds].map((userId) =>
        db.collection('users').doc(userId),
      )
      const userSnaps = userRefs.length
        ? await transaction.getAll(...userRefs)
        : []
      for (const userSnap of userSnaps) {
        if (!userSnap.exists) continue
        const user = userSnap.data()
        const updates = ['myTests', 'myAnswers'].flatMap((field) =>
          isRecord(user[field]) && Object.hasOwn(user[field], studyId)
            ? [
                new admin.firestore.FieldPath(field, studyId),
                admin.firestore.FieldValue.delete(),
              ]
            : [],
        )
        if (updates.length) transaction.update(userSnap.ref, ...updates)
      }
      transaction.delete(studyRef)

      return { status: 'deleted' }
    })
  },
})
