// imports
import Controller from '@/app/plugins/firebase/FirebaseFirestoreRepository'
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db } from '@/app/plugins/firebase'
import UserController from '../features/auth/controllers/UserController'
import { instantiateStudyByType } from '@/shared/constants/methodDefinitions'
import StudyAnswer from '@/shared/models/StudyAnswer'
import { getAuth } from 'firebase/auth'
import { FirebaseFunctionsController } from '@/app/plugins/firebase/FirebaseFunctionsService'
import Participant from '../shared/models/Participant'
import {
  applyStudyUpdatePatch,
  cloneStudyData,
  createStudyUpdatePatch,
} from '@/shared/utils/studyUpdatePatch'

const COLLECTION = 'tests'
const userController = new UserController()
const studySnapshots = new Map()

const studyData = (study) =>
  typeof study?.toFirestore === 'function' ? study.toFirestore() : study

const rememberStudy = (study) => {
  if (study?.id) {
    const snapshot = cloneStudyData(studyData(study))
    delete snapshot.id
    studySnapshots.set(study.id, snapshot)
  }
  return study
}

export default class StudyController extends Controller {
  constructor() {
    super()
  }

  async createStudy(payload) {
    const createdBy = getAuth().currentUser?.uid ?? null
    const studyDoc = doc(collection(db, COLLECTION))
    const answerDoc = doc(collection(db, 'answers'))
    payload.answersDocId = answerDoc.id
    const study = payload.toFirestore()
    const answer = new StudyAnswer({
      type: payload.testType,
      createdBy,
      studyId: studyDoc.id,
    })
    const batch = writeBatch(db)
    batch.set(studyDoc, study)
    batch.set(answerDoc, answer.toFirestore())
    await batch.commit()
    return studyDoc
  }
  async duplicateStudy(payload) {
    return this.createStudy(payload.test)
  }

  async deleteStudy(payload) {
    try {
      const testToDelete = await super.readOne(COLLECTION, payload.id)
      if (!testToDelete.exists()) {
        return null
      }

      const collaborators = await testToDelete.data()
      const cooperators = collaborators.cooperators
      if (cooperators) {
        const promises = []

        for (const cooperator of cooperators) {
          // Add the call to remove notifications for the test being deleted
          promises.push(
            userController.removeTestFromUser(cooperator.userDocId, payload.id),
          )
        }
        await Promise.all(promises)
      }
      // Remove only the deleted test from the admin's myTests/myAnswers via a
      // fresh read, instead of overwriting the whole user doc with a stale copy.
      await userController.removeTestFromUser(
        payload.testAdmin.userDocId,
        payload.id,
      )
      await super.delete(COLLECTION, payload.id)
      studySnapshots.delete(payload.id)
    } catch (error) {
      throw error
    }
  }

  async updateStudy(payload) {
    try {
      const { id, ...partialStudy } = payload
      const isFullStudy = typeof payload.toFirestore === 'function'
      const study = isFullStudy ? payload.toFirestore() : partialStudy
      const previousStudy = studySnapshots.get(id)
      const studyPatch = previousStudy
        ? isFullStudy
          ? createStudyUpdatePatch(previousStudy, study)
          : Object.entries(study)
              .filter(([field]) => field !== 'id')
              .map(([field, value]) =>
                value === undefined
                  ? { path: [field], delete: true }
                  : { path: [field], value: cloneStudyData(value) },
              )
        : null

      const response =
        await FirebaseFunctionsController.callHttpsCallableFunction(
          'updateStudyWithAudit',
          {
            studyId: id,
            study: studyPatch ? {} : study,
            ...(studyPatch ? { studyPatch } : {}),
          },
        )

      let rebasedStudy
      if (studyPatch) {
        const latestStudy = studySnapshots.get(id) ?? previousStudy
        const updatedStudy = applyStudyUpdatePatch(latestStudy, studyPatch)
        studySnapshots.set(id, updatedStudy)
        rebasedStudy = instantiateStudyByType(updatedStudy.testType, {
          ...updatedStudy,
          id,
        })
      }

      return {
        ...response.data,
        ...(rebasedStudy ? { rebasedStudy } : {}),
      }
    } catch (e) {
      throw e
    }
  }

  async acceptStudyCollaboration(payload) {
    const response =
      await FirebaseFunctionsController.callHttpsCallableFunction(
        'manageStudyMembership',
        {
          studyId: payload.studyId ?? payload.test?.id,
          action: 'accept',
          membershipType: payload.membershipType,
          targetUserId: payload?.cooperator?.id,
          targetEmail: payload?.cooperator?.email,
          ...(payload.inviteToken ? { inviteToken: payload.inviteToken } : {}),
        },
      )
    return response.data
  }

  async getStudy(parameter) {
    const res = await super.readOne(COLLECTION, parameter.id)
    if (!res.exists()) return null

    const rawData = Object.assign({ id: res.id }, res.data())
    return rememberStudy(instantiateStudyByType(rawData.testType, rawData))
  }

  async getStudyForSession({ studyId, sessionId }) {
    const response =
      await FirebaseFunctionsController.callHttpsCallableFunction(
        'getStudyForSession',
        { studyId, sessionId },
      )
    const study = response.data?.study
    return study ? instantiateStudyByType(study.testType, study) : null
  }

  async getPublicStudies() {
    const q = {
      field: 'isPublic',
      value: true,
      condition: '==',
    }
    const res = await super.query(COLLECTION, q)
    return res.docs.map((t) => {
      const rawData = Object.assign({ id: t.id }, t.data())
      return rememberStudy(instantiateStudyByType(rawData.testType, rawData))
    })
  }

  async getAllStudies() {
    try {
      const response = await super.readAll('tests')
      const res = response.map((data) => {
        return rememberStudy(instantiateStudyByType(data.testType, data))
      })
      return res
    } catch (err) {
      throw err
    }
  }

  async getStudyParticipants({ studyId }) {
    const response = await super.readAll(`tests/${studyId}/participants`)
    return response.map((data) => Participant.toParticipant(data))
  }

  async getStudyAdminDetails({ studyId, answersDocId, testType }) {
    const [participants, answerData] = await Promise.all([
      this.getStudyParticipants({ studyId }),
      (async () => {
        if (answersDocId) {
          const answerSnapshot = await super.readOne('answers', answersDocId)
          return answerSnapshot.exists() ? answerSnapshot.data() : null
        }

        const answerQuery = await super.query('answers', {
          field: 'studyId',
          value: studyId,
          condition: '==',
        })
        return answerQuery.docs[0]?.data() ?? null
      })(),
    ])
    const normalizedType = String(testType || '').toUpperCase()
    const answerKey =
      normalizedType === 'USER'
        ? 'taskAnswers'
        : normalizedType === 'CARD_SORTING'
          ? 'cardSortingAnswers'
          : normalizedType === 'FOCUS_GROUP'
            ? 'sessions'
            : 'heuristicAnswers'
    const responseRecords = answerData?.[answerKey]
    const responseCount =
      responseRecords && typeof responseRecords === 'object'
        ? Object.keys(responseRecords).length
        : Array.isArray(responseRecords)
          ? responseRecords.length
          : 0

    return {
      participants,
      answerDocumentExists: Boolean(answerData),
      responseCount,
    }
  }

  async getAcceptedParticipant({ studyId, userId }) {
    if (!studyId || !userId) {
      return null
    }

    const response = await super.query(`tests/${studyId}/participants`, {
      field: 'userDocId',
      value: userId,
      condition: '==',
    })

    const participant = response.docs[0]

    if (!participant || participant.data()?.accepted !== true) {
      return null
    }

    return Participant.toParticipant({
      id: participant.id,
      ...participant.data(),
    })
  }

  subscribeToStudy(studyId, callback) {
    const docRef = doc(db, COLLECTION, studyId)
    return onSnapshot(docRef, (doc) => {
      if (doc.exists()) {
        const rawData = Object.assign({ id: doc.id }, doc.data())
        const study = instantiateStudyByType(rawData.testType, rawData)
        rememberStudy(study)
        callback(study)
      }
    })
  }

  // Fires onCreated when a calibration is saved for authId (logged-in or anonymous) after subscribing
  subscribeToCalibration(authId, onCreated) {
    let firstSnapshot = true
    return onSnapshot(
      query(collection(db, 'calibrations'), where('userId', '==', authId)),
      (snapshot) => {
        if (firstSnapshot) {
          firstSnapshot = false
          return
        }
        if (snapshot.docChanges().some((c) => c.type === 'added')) onCreated()
      },
    )
  }
}
