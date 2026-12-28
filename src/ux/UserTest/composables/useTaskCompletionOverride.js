import { computed, ref } from 'vue'
import { useStore } from 'vuex'
import {
  STUDY_ROLE,
  resolveStudyAccess,
} from '@/shared/utils/studyAccessPolicy'
import { showError, showSuccess } from '@/shared/utils/toast'

export function useTaskCompletionOverride() {
  const store = useStore()
  const savingKey = ref('')

  const canEditTaskCompletion = computed(() => {
    const study = store.getters.test
    const user = store.getters.user
    return resolveStudyAccess(study, user).role === STUDY_ROLE.ADMIN
  })

  const answersDocId = computed(
    () =>
      store.getters.test?.answersDocId ||
      store.state.Answer?.testAnswerDocument?.id ||
      '',
  )

  const updateTaskCompletion = async ({ userDocId, taskId, completed }) => {
    if (!canEditTaskCompletion.value) return false
    if (!userDocId || taskId == null || !answersDocId.value) return false

    const key = `${userDocId}:${taskId}`
    savingKey.value = key
    try {
      await store.dispatch('updateTaskCompletion', {
        answersDocId: answersDocId.value,
        userDocId,
        taskId,
        completed: completed === true,
        adminId: store.getters.user?.id || store.getters.user?.uid || null,
      })
      showSuccess('analytics.completionOverride.updateSuccess')
      return true
    } catch (error) {
      console.error('[TaskCompletion] Failed to update completion:', error)
      showError('analytics.completionOverride.updateError')
      return false
    } finally {
      if (savingKey.value === key) savingKey.value = ''
    }
  }

  const isSavingTaskCompletion = (userDocId, taskId) =>
    savingKey.value === `${userDocId}:${taskId}`

  return {
    canEditTaskCompletion,
    updateTaskCompletion,
    isSavingTaskCompletion,
  }
}
