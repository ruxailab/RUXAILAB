/**
 * Test Store Module
 * @module Test
 */

import StudyController from '@/controllers/StudyController'
import UserController from '@/features/auth/controllers/UserController'
import { getAuth } from 'firebase/auth'
import { STUDY_TYPES } from '@/shared/constants/methodDefinitions'
import { buildUserStudyList } from '@/shared/utils/userStudyList'

const studyController = new StudyController()

export default {
  state: {
    Test: null,
    tests: [],
    publicTests: [],
    testStructure: null,
    answersId: null,
    module: 'test',
    studyCategory: null,
    studyMethod: null,
    studyType: null,
    selectedTemplate: null,
    aiStudyDraft: null,
    participants: [],
  },
  getters: {
    tests(state) {
      return state.tests
    },
    publicTests(state) {
      return state.publicTests
    },
    test(state) {
      return state.Test
    },
    testStructure(state) {
      return state.testStructure
    },
    coops(state) {
      return state.Test.coop
    },
    participants(state) {
      return state.participants
    },
  },
  mutations: {
    SET_TEST(state, payload) {
      state.Test = payload
      if (
        payload?.testStructure &&
        payload.testType === STUDY_TYPES.HEURISTIC
      ) {
        state.heuristics = Object.entries(payload.testStructure)
          .filter(([key]) => !isNaN(key))
          .map(([_, value]) => ({ ...value }))
        state.testWeights = payload.testWeights || {}
      }
    },
    SET_TESTS(state, payload) {
      state.tests = payload
    },
    REMOVE_STUDY(state, studyId) {
      state.tests = state.tests.filter((study) => study.id !== studyId)
      state.publicTests = state.publicTests.filter(
        (study) => study.id !== studyId,
      )
      if (state.Test?.id === studyId) state.Test = null
    },
    SET_PUBLIC_TESTS(state, payload) {
      state.publicTests = payload
    },
    SET_TEST_EVALUATOR_INFO(state, payload) {
      if (state.Test) {
        state.Test.evaluatorInfo = payload
      }
    },
    SET_TEST_STRUCTURE(state, payload) {
      state.testStructure = { ...payload }
    },
    SET_CARDSORTING_OPTIONS_TEST_STRUCTURE(state, payload) {
      state.testStructure.cardSorting = state.testStructure.cardSorting || {}
      state.testStructure.cardSorting.options = payload
    },
    SET_CARDSORTING_CATEGORIES_TEST_STRUCTURE(state, payload) {
      state.testStructure.cardSorting = state.testStructure.cardSorting || {}
      state.testStructure.cardSorting.categories = payload
    },
    SET_CARDSORTING_CARD_TEST_STRUCTURE(state, payload) {
      state.testStructure.cardSorting = state.testStructure.cardSorting || {}
      state.testStructure.cardSorting.cards = payload
    },
    SET_STUDY_CATEGORY(state, payload) {
      state.studyCategory = payload
    },
    SET_STUDY_METHOD(state, payload) {
      state.studyMethod = payload
    },
    SET_STUDY_TYPE(state, payload) {
      state.studyType = payload
    },
    SET_SELECTED_TEMPLATE(state, payload) {
      state.selectedTemplate = payload
    },
    SET_AI_STUDY_DRAFT(state, payload) {
      state.aiStudyDraft = payload
    },
    CLEAR_AI_STUDY_DRAFT(state) {
      state.aiStudyDraft = null
    },
    RESET_STUDY_DETAILS(state) {
      state.studyCategory = null
      state.studyMethod = null
      state.studyType = null
      state.selectedTemplate = null
      state.aiStudyDraft = null
    },
    SET_CALIBRATION_CONFIG(state, payload) {
      if (state.Test) {
        state.Test.calibrationConfig = payload
      }
    },
    CLEAN_TEST(state) {
      state.Test = null
      state.testStructure = null
      state.heuristics = null
      state.testWeights = null
      state.answersId = null
      state.module = 'test'
    },
    SET_PARTICIPANTS(state, payload) {
      state.participants = payload
    },
  },
  actions: {
    subscribeToCalibration(_, { authId, studyId, onCreated }) {
      return studyController.subscribeToCalibration(authId, studyId, onCreated)
    },

    async createStudy({ commit }, payload) {
      commit('setLoading', true)
      try {
        const res = await studyController.createStudy(payload)
        payload.id = res.id
        commit('SET_TEST', payload)
        return res.id
      } catch (err) {
        commit('setError', {
          errorCode: 'studyError',
          message: err,
        })
        return null
      } finally {
        commit('setLoading', false)
      }
    },

    async duplicateStudy({ commit }, payload) {
      commit('setLoading', true)
      try {
        await studyController.duplicateStudy(payload)
      } catch (err) {
        commit('setError', {
          errorCode: 'studyError',
          message: err,
        })
        return null
      } finally {
        commit('setLoading', false)
      }
    },

    async deleteStudy({ commit }, payload) {
      commit('setLoading', true)
      try {
        await studyController.deleteStudy(payload)
        commit('REMOVE_STUDY', payload.id)
      } catch (err) {
        commit('setError', {
          errorCode: 'studyError',
          message: err,
        })
        throw err
      } finally {
        commit('setLoading', false)
      }
    },

    async updateStudy({ commit }, payload) {
      commit('setLoading', true)
      try {
        const result = await studyController.updateStudy(payload)
        commit('SET_TEST', result?.rebasedStudy ?? payload)
        return result
      } catch (err) {
        commit('setError', {
          errorCode: 'studyError',
          message: err,
        })
        return null
      } finally {
        commit('setLoading', false)
      }
    },

    async acceptStudyCollaboration({ commit }, payload) {
      commit('setLoading', true)
      try {
        await studyController.acceptStudyCollaboration(payload)
      } catch (err) {
        commit('setError', {
          errorCode: 'studyError',
          message: err,
        })
        // Callers (notably invite acceptance) must be able to distinguish a
        // completed membership update from a failed callable request.
        throw err
      } finally {
        commit('setLoading', false)
      }
    },

    async getStudy({ commit }, payload) {
      commit('setLoading', true)
      try {
        const res = await studyController.getStudy(payload)
        commit('SET_TEST', res)
        return res
      } catch (err) {
        commit('setError', {
          errorCode: 'studyError',
          message: err,
        })
      } finally {
        commit('setLoading', false)
      }
    },

    async getStudyForSession({ commit }, payload) {
      commit('setLoading', true)
      try {
        const study = await studyController.getStudyForSession(payload)
        if (study) commit('SET_TEST', study)
        return study
      } finally {
        commit('setLoading', false)
      }
    },

    async getAllStudies({ commit }) {
      commit('setLoading', true)
      try {
        const res = await studyController.getAllStudies()
        commit('SET_TESTS', res)
      } catch (err) {
        commit('setError', {
          errorCode: 'studyError',
          message: err,
        })
      } finally {
        commit('setLoading', false)
      }
    },

    async getPublicStudies({ commit }) {
      commit('setLoading', true)
      try {
        const res = await studyController.getPublicStudies()
        commit('SET_PUBLIC_TESTS', res)
      } catch (err) {
        commit('setError', {
          errorCode: 'studyError',
          message: err,
        })
      } finally {
        commit('setLoading', false)
      }
    },

    async getTestsAdminByUser({ commit }) {
      commit('setLoading', true)
      try {
        const auth = getAuth()
        const user = auth.currentUser

        if (user) {
          const userController = new UserController()
          const userDoc = await userController.getUserWithStudies(user.uid)

          if (userDoc) {
            // Study Memberships (`myTests`) and participation records
            // (`myAnswers`) are merged per study: a user who is a member and
            // a participant of the same study sees it once.
            const tests = buildUserStudyList(userDoc.myTests, userDoc.myAnswers)
            commit('SET_TESTS', tests)
          }
        }
      } catch (err) {
        commit('setError', {
          errorCode: 'studyError',
          message: err,
        })
      } finally {
        commit('setLoading', false)
      }
    },

    async getStudyParticipants({ commit }, { studyId }) {
      commit('setLoading', true)
      try {
        const participants = await studyController.getStudyParticipants({
          studyId,
        })

        commit('SET_PARTICIPANTS', participants)

        return participants
      } catch (err) {
        commit('setError', {
          errorCode: 'getParticipantsError',
          message: err,
        })

        throw err
      } finally {
        commit('setLoading', false)
      }
    },

    async getStudyAdminDetails({ commit }, payload) {
      commit('setLoading', true)
      try {
        return await studyController.getStudyAdminDetails(payload)
      } catch (err) {
        commit('setError', {
          errorCode: 'studyDetailsError',
          message: err,
        })
        throw err
      } finally {
        commit('setLoading', false)
      }
    },

    async getStudyResponseSummaries({ commit }, studies) {
      commit('setLoading', true)
      try {
        return await studyController.getStudyResponseSummaries(studies)
      } catch (err) {
        commit('setError', {
          errorCode: 'studyDetailsError',
          message: err,
        })
        throw err
      } finally {
        commit('setLoading', false)
      }
    },

    async getAcceptedStudyParticipant(_, { studyId, userId }) {
      if (!studyId || !userId) return null
      return studyController.getAcceptedParticipant({ studyId, userId })
    },
  },
}
