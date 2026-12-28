import Controller from '@/app/plugins/firebase/FirebaseFirestoreRepository'
import { FirebaseFunctionsController } from '@/app/plugins/firebase/FirebaseFunctionsService'
import { arrayUnion, arrayRemove } from 'firebase/firestore'
import UserController from '../../features/auth/controllers/UserController'
import {
  instantiateStudyAnswerByType,
  STUDY_TYPES,
} from '@/shared/constants/methodDefinitions'
import UserStudyEvaluatorAnswer from '@/ux/UserTest/models/UserStudyEvaluatorAnswer'
import {
  buildTaskCompletionOverride,
  resolveTaskEntry,
} from '@/ux/UserTest/utils/taskCompletionOverride'
const COLLECTION = 'answers'

const userController = new UserController()

export default class AnswerController extends Controller {
  async getAnswerById(payload) {
    if (!payload) return null

    const res = await super.readOne(COLLECTION, payload)
    if (!res.exists()) return null

    const data = res.data()
    return instantiateStudyAnswerByType(data.type, {
      id: res.id,
      ...data,
    })
  }

  async getMyStudyAnswer(studyId) {
    const response =
      await FirebaseFunctionsController.callHttpsCallableFunction(
        'getMyStudyAnswer',
        { studyId },
      )
    return instantiateStudyAnswerByType(response.data.type, response.data)
  }

  async createAnswer(payload) {
    return super.create(COLLECTION, payload.toFirestore())
  }

  async linkAnswerToStudy(answerId, studyId) {
    return super.update(COLLECTION, answerId, { studyId })
  }

  async updateUserAnswer(payload) {
    if (!payload?.cooperatorId || !payload?.testDocId || !payload?.data) {
      return null
    }

    const userToUpdate = await userController.getById(payload.cooperatorId)
    if (!userToUpdate) {
      return null
    }

    userToUpdate.myAnswers = userToUpdate.myAnswers || {}
    const currentAnswer = userToUpdate.myAnswers[`${payload.testDocId}`]

    // No answer document linked yet (common for pending/new collaborators).
    // Role changes should not fail because of missing answer metadata.
    if (!currentAnswer || typeof currentAnswer !== 'object') {
      return null
    }

    return userController.update(userToUpdate.id, {
      studyMembershipUpdateId: payload.testDocId,
      [`myAnswers.${payload.testDocId}`]: {
        ...currentAnswer,
        ...payload.data,
      },
    })
  }

  async removeUserAnswer(payload) {
    const userToUpdate = await userController.getById(payload.cooperatorId)

    // Remove it from user
    return userController.update(userToUpdate.id, {
      studyMembershipUpdateId: payload.testDocId,
      [`myAnswers.${payload.testDocId}`]: this.getDeleteField(),
    })
  }

  async saveTestAnswer(payload, answersDocId, testType) {
    payload.lastUpdate = Date.now()

    const fieldToUpdate = {}

    if (testType === STUDY_TYPES.HEURISTIC) {
      fieldToUpdate[`heuristicAnswers.${payload.userDocId}`] =
        payload.toFirestore()
    } else if (testType === STUDY_TYPES.CARD_SORTING) {
      fieldToUpdate[`cardSortingAnswers.${payload.userDocId}`] =
        payload.toFirestore()
    } else if (testType === STUDY_TYPES.USER) {
      if (!payload.userDocId) {
        const taskAnswer = (await this.getAnswerById(answersDocId)).taskAnswers // get taskAnswers

        const taskAnswerCount = Object.keys(taskAnswer || {}).length // get number of taskAnswers

        fieldToUpdate[`taskAnswers.Ev${taskAnswerCount + 1}`] =
          payload.toFirestore() // add new taskAnswer with EV prefix for anonymous answers
      } else {
        // Re-read the server answer so browser-tracking fields written by ingest
        // are not wiped when the client replaces taskAnswers.{uid}.
        const existing = await this.getAnswerById(answersDocId)
        const savedUser = existing?.taskAnswers?.[payload.userDocId]
        const merged = savedUser
          ? UserStudyEvaluatorAnswer.mergeProgress(savedUser, payload)
          : payload
        fieldToUpdate[`taskAnswers.${payload.userDocId}`] = merged.toFirestore()
      }
    }
    await super.update(COLLECTION, answersDocId, fieldToUpdate)
  }

  async updateTaskAnswer(payload, answersDocId) {
    const fieldPath = `taskAnswers.${payload.userDocId}`
    const existing = await this.getAnswerById(answersDocId)
    const savedUser = existing?.taskAnswers?.[payload.userDocId]
    const data = savedUser
      ? UserStudyEvaluatorAnswer.mergeProgress(savedUser, {
          ...payload,
          lastUpdate: Date.now(),
        })
      : new UserStudyEvaluatorAnswer({
          ...payload,
          lastUpdate: Date.now(),
        })
    await super.update(COLLECTION, answersDocId, {
      [fieldPath]: data.toFirestore(),
    })
  }

  async updateTaskCompletion({
    answersDocId,
    userDocId,
    taskId,
    completed,
    adminId,
  }) {
    if (
      !answersDocId ||
      !userDocId ||
      taskId == null ||
      typeof completed !== 'boolean'
    ) {
      throw new Error('Invalid task completion update')
    }

    const existing = await this.getAnswerById(answersDocId)
    const userAnswer = existing?.taskAnswers?.[userDocId]
    const { key, task } = resolveTaskEntry(userAnswer?.tasks, taskId)
    if (!task) {
      throw new Error('Task answer not found')
    }

    const fields = buildTaskCompletionOverride({
      task,
      completed,
      adminId,
    })
    if (!fields) {
      return { taskKey: key, fields: null }
    }

    const base = `taskAnswers.${userDocId}.tasks.${key}`
    const update = {}
    Object.entries(fields).forEach(([field, value]) => {
      update[`${base}.${field}`] = value
    })
    await super.update(COLLECTION, answersDocId, update)
    return { taskKey: key, fields }
  }

  async updateTaskTranscriptionMeta({
    answersDocId,
    userDocId,
    taskId,
    latestId,
  }) {
    const base = `taskAnswers.${userDocId}.tasks.${taskId}`

    const update = {
      [`${base}.transcriptionDocId`]: latestId,
    }
    return super.update(COLLECTION, answersDocId, update)
  }

  async setTaskTranscriptionMeta({
    answersDocId,
    userDocId,
    taskId,
    transcriptionDocId,
  }) {
    const base = `taskAnswers.${userDocId}.tasks.${taskId}`

    const update = {
      [`${base}.transcriptionDocId`]: transcriptionDocId,
    }
    return super.update(COLLECTION, answersDocId, update)
  }

  async addTaskMarker({ answersDocId, userDocId, taskId, marker }) {
    const fieldPath = `taskAnswers.${userDocId}.tasks.${taskId}.markers`
    return super.update(COLLECTION, answersDocId, {
      [fieldPath]: arrayUnion(marker),
    })
  }

  async removeTaskMarker({ answersDocId, userDocId, taskId, marker }) {
    const fieldPath = `taskAnswers.${userDocId}.tasks.${taskId}.markers`
    return super.update(COLLECTION, answersDocId, {
      [fieldPath]: arrayRemove(marker),
    })
  }

  // Firestore can't apply arrayUnion and arrayRemove to the same field in one
  // write. Adding first means a failed second write leaves a duplicate rather
  // than losing the annotation.
  async updateTaskMarker({
    answersDocId,
    userDocId,
    taskId,
    previous,
    marker,
  }) {
    await this.addTaskMarker({ answersDocId, userDocId, taskId, marker })
    return this.removeTaskMarker({
      answersDocId,
      userDocId,
      taskId,
      marker: previous,
    })
  }

  async updateTaskSegment({
    answersDocId,
    userDocId,
    taskId,
    previous,
    segment,
  }) {
    await this.addTaskSegment({ answersDocId, userDocId, taskId, segment })
    return this.removeTaskSegment({
      answersDocId,
      userDocId,
      taskId,
      segment: previous,
    })
  }

  async addTaskSegment({ answersDocId, userDocId, taskId, segment }) {
    const fieldPath = `taskAnswers.${userDocId}.tasks.${taskId}.segments`
    return super.update(COLLECTION, answersDocId, {
      [fieldPath]: arrayUnion(segment),
    })
  }

  async removeTaskSegment({ answersDocId, userDocId, taskId, segment }) {
    const fieldPath = `taskAnswers.${userDocId}.tasks.${taskId}.segments`
    return super.update(COLLECTION, answersDocId, {
      [fieldPath]: arrayRemove(segment),
    })
  }
}
