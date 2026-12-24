<template>
  <v-stepper
    :model-value="step"
    class="pa-sm-6"
    non-linear
    @update:model-value="goToStep"
  >
    <v-stepper-header>
      <v-stepper-item
        :complete="step > 1"
        :step="1"
        value="1"
        editable
        :title="$t('CreateTask.stepper.basicInfo')"
      />
      <v-divider />
      <v-stepper-item
        :complete="step > 2"
        :step="2"
        value="2"
        editable
        :title="$t('CreateTask.stepper.configuration')"
      />
      <v-divider />
      <v-stepper-item
        :complete="step > 3"
        :step="3"
        value="3"
        editable
        :title="$t('CreateTask.stepper.advanced')"
      />
      <v-divider />
      <v-stepper-item
        :complete="step > 4"
        :step="4"
        value="4"
        editable
        :title="$t('CreateTask.stepper.preview')"
      />
    </v-stepper-header>

    <!-- Content Area with v-if for forced re-rendering -->
    <div class="stepper-content">
      <v-card-text v-show="step === '1'">
        <TaskBasicInfo
          ref="taskBasicInfoRef"
          :model-value="localTask"
          :validation-rules="requiredRule"
          @update:model-value="handleTaskUpdate"
        />
      </v-card-text>

      <v-card-text v-if="step === '2'">
        <TaskConfiguration
          ref="taskConfigurationRef"
          :model-value="localTask"
          :select-items="selectItems"
          :validation-rules="requiredRule"
          @update:model-value="handleTaskUpdate"
        />
      </v-card-text>

      <v-card-text v-if="step === '3'">
        <TaskAdvancedOptions
          ref="taskAdvancedRef"
          :model-value="localTask"
          @update:model-value="handleTaskUpdate"
        />
      </v-card-text>

      <v-card-text v-if="step === '4'">
        <TaskPreview :task="localTask" />
      </v-card-text>
    </div>

    <div class="stepper-actions">
      <div class="stepper-actions__left">
        <v-btn
          color="red-lighten-1"
          variant="text"
          @click="$emit('update:dialog', false)"
        >
          {{ $t('buttons.cancel') }}
        </v-btn>

        <v-btn
          v-if="Number.parseInt(step, 10) > 1"
          variant="outlined"
          class="ml-2"
          @click="goToPreviousStep"
        >
          {{ $t('buttons.previous') }}
        </v-btn>
      </div>

      <div class="stepper-actions__right">
        <v-btn
          v-if="Number.parseInt(step, 10) < 4"
          color="primary"
          @click="goToNextStep"
        >
          {{ $t('buttons.next') }}
        </v-btn>

        <v-btn
          v-else
          class="text-white bg-orange"
          :disabled="props.task?.isTemplate"
          @click="valida()"
        >
          {{ $t('common.save') }}
        </v-btn>
      </div>
    </div>
  </v-stepper>
</template>

<script setup>
import { ref, computed, nextTick, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import TaskBasicInfo from './task-steps/TaskBasicInfo.vue'
import TaskConfiguration from './task-steps/TaskConfiguration.vue'
import TaskAdvancedOptions from './task-steps/TaskAdvancedOptions.vue'
import TaskPreview from './task-steps/TaskPreview.vue'
import Task from '../models/Task'
import { isValidEstimatedTime } from './task-steps/estimatedTimeValidation'

const { t } = useI18n()

const props = defineProps({
  task: {
    type: Object,
    required: true,
  },
})

const taskBasicInfoRef = ref(null)
const taskConfigurationRef = ref(null)
const taskAdvancedRef = ref(null)

const emit = defineEmits([
  'validate',
  'update:task',
  'complete',
  'update:dialog',
])

const step = ref('1')
const localTask = ref(Task.fromJson({ ...props.task }))

watch(
  () => props.task,
  (newTask) => {
    localTask.value = Task.fromJson({ ...newTask })
  },
)

// Required props for the step components - using computed for i18n reactivity
const selectItems = computed(() => [
  { label: t('CreateTask.selectItems.noAnswer'), value: 'no-answer' },
  { label: t('CreateTask.selectItems.shortAnswer'), value: 'post-test' },
  { label: t('CreateTask.selectItems.paragraphAnswer'), value: 'text-area' },
  { label: t('CreateTask.selectItems.googleFormsLink'), value: 'post-form' },
  { label: t('CreateTask.selectItems.nasaTlx'), value: 'nasa-tlx' },
  { label: t('CreateTask.selectItems.sus'), value: 'sus' },
  { label: t('CreateTask.selectItems.tam1'), value: 'tam-1' },
  { label: t('CreateTask.selectItems.tam2'), value: 'tam-2' },
  { label: t('CreateTask.selectItems.tam3'), value: 'tam-3' },
  { label: t('CreateTask.selectItems.sart'), value: 'sart' },
])

const requiredRule = computed(() => [
  (v) => !!v || t('CreateTask.validation.fieldRequired'),
])

const handleTaskUpdate = (updatedTask) => {
  localTask.value = Task.fromJson({ ...updatedTask })
  emit('update:task', localTask.value)
}

const goToNextStep = () => {
  const currentStepNum = Number.parseInt(step.value, 10)

  // Validate the current step before allowing movement
  const isStepValid = valida()

  if (isStepValid) {
    if (currentStepNum < 4) {
      step.value = String(currentStepNum + 1)
    } else {
      emit('complete', localTask.value)
    }
  }
}

const goToPreviousStep = () => {
  const currentStepNum = Number.parseInt(step.value, 10)
  if (currentStepNum > 1) {
    step.value = String(currentStepNum - 1)
  }
}

const validateConfiguration = () => {
  if (
    localTask.value.taskType &&
    isValidEstimatedTime(localTask.value.estimatedTime)
  ) {
    return true
  }

  step.value = '2'
  nextTick(() => taskConfigurationRef.value?.validate())
  return false
}

const goToStep = (targetStep) => {
  const target = Number.parseInt(targetStep, 10)
  const current = Number.parseInt(step.value, 10)

  if (target > current && !valida(false)) return
  if (target > 2 && !validateConfiguration()) return
  step.value = String(targetStep)
}

const valida = (shouldEmit = true) => {
  const currentStepNum = Number.parseInt(step.value, 10)

  if (currentStepNum === 1) {
    const descOk = taskBasicInfoRef.value?.checkDescriptionValidation()
    const nameOk = taskBasicInfoRef.value?.checkTaskNameValidation()
    return !!(nameOk && descOk)
  }

  if (currentStepNum === 2) {
    return taskConfigurationRef.value?.validate() || false
  }

  if (currentStepNum === 3) {
    return taskAdvancedRef.value?.validate
      ? taskAdvancedRef.value.validate()
      : true
  }

  if (currentStepNum === 4) {
    if (!validateConfiguration()) return false
    if (shouldEmit) {
      emit('validate', localTask.value)
    }
    return true
  }

  return true
}

const resetVal = () => {
  step.value = '1'
  localTask.value = Task.fromJson({ ...props.task })
}

defineExpose({ valida, resetVal })
</script>

<style scoped>
.stepper-content {
  min-height: 400px;
  padding: 16px;
}

.stepper-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 16px 16px;
}

.stepper-actions__left,
.stepper-actions__right {
  display: flex;
  align-items: center;
}

.stepper-actions__right {
  margin-left: auto;
}
</style>
