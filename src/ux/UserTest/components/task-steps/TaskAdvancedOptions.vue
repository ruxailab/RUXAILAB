<template>
  <div class="task-advanced-options">
    <div class="step-header mb-6">
      <h3 class="text-h6 font-weight-bold mb-2">
        {{ title || $t('CreateTask.advanced.stepTitle') }}
      </h3>
      <p class="text-body-2 text-grey-darken-1 mb-0">
        {{ description || $t('CreateTask.advanced.stepDescription') }}
      </p>
    </div>

    <div class="options-grid">
      <!-- Eye Tracking -->
      <TaskOptionToggleCard
        v-if="showEyeTracking"
        v-model="localTask.hasEye"
        icon="mdi-eye-outline"
        :title="$t('switches.eyeTracker')"
        :description="$t('CreateTask.advanced.eyeTrackingDesc')"
        @change="validateStep"
      />

      <!-- Screen Recording -->
      <TaskOptionToggleCard
        v-model="localTask.hasScreenRecord"
        icon="mdi-monitor-screenshot"
        :title="$t('switches.screenRecord')"
        :description="$t('CreateTask.advanced.screenRecordDesc')"
        @change="validateStep"
      />

      <!-- Camera Recording -->
      <TaskOptionToggleCard
        v-model="localTask.hasCamRecord"
        icon="mdi-video-outline"
        :title="$t('switches.camera')"
        :description="$t('CreateTask.advanced.cameraDesc')"
        @change="validateStep"
      />

      <!-- Audio Recording -->
      <TaskOptionToggleCard
        v-model="localTask.hasAudioRecord"
        icon="mdi-microphone-outline"
        :title="$t('switches.audioRecord')"
        :description="$t('CreateTask.advanced.audioDesc')"
        @change="validateStep"
      />

      <!-- Mouse Tracking -->
      <TaskOptionToggleCard
        v-if="showMouseTracking"
        v-model="localTask.hasMouseTracking"
        icon="mdi-mouse"
        :title="$t('switches.mouseTracking')"
        :description="$t('CreateTask.advanced.mouseTrackingDesc')"
        :warning="$t('CreateTask.advanced.mouseTrackingPerformanceWarning')"
        @change="validateStep"
      />
    </div>

    <!-- Privacy Notice -->
    <v-alert
      v-if="hasAnyRecording"
      type="info"
      variant="tonal"
      class="mt-6"
      icon="mdi-shield-account-outline"
    >
      <v-alert-title>{{
        $t('CreateTask.advanced.privacyNotice')
      }}</v-alert-title>
      <div class="text-body-2 mt-2">
        {{ $t('CreateTask.advanced.privacyText') }}
        <ul class="mt-2">
          <li>{{ $t('CreateTask.advanced.privacyItem1') }}</li>
          <li>{{ $t('CreateTask.advanced.privacyItem2') }}</li>
          <li>{{ $t('CreateTask.advanced.privacyItem3') }}</li>
          <li>{{ $t('CreateTask.advanced.privacyItem4') }}</li>
          <li v-if="canSummarizeAudio">
            {{ $t('CreateTask.advanced.privacyItemAiSummary') }}
          </li>
        </ul>
      </div>
    </v-alert>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useStore } from 'vuex'
import { USER_STUDY_SUBTYPES } from '@/shared/constants/methodDefinitions'
import TaskOptionToggleCard from './TaskOptionToggleCard.vue'

const props = defineProps({
  modelValue: {
    type: Object,
    required: true,
  },
  showEyeTracking: {
    type: Boolean,
    default: true,
  },
  title: {
    type: String,
    default: '',
  },
  description: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['update:modelValue', 'validate'])

const store = useStore()

const localTask = ref({ ...props.modelValue })

const canSummarizeAudio = computed(
  () =>
    localTask.value.hasAudioRecord &&
    store.getters.test?.subType === USER_STUDY_SUBTYPES.UNMODERATED,
)

const browserSignalCaptureEnabled =
  process.env.VUE_APP_BROWSER_SIGNAL_CAPTURE_ENABLED === 'true'

const hasTaskLink = computed(
  () =>
    !!(localTask.value?.taskLink && String(localTask.value.taskLink).trim()),
)

const showMouseTracking = computed(
  () => browserSignalCaptureEnabled && hasTaskLink.value,
)

const hasAnyRecording = computed(() => {
  return (
    (props.showEyeTracking && localTask.value.hasEye) ||
    localTask.value.hasScreenRecord ||
    localTask.value.hasCamRecord ||
    localTask.value.hasAudioRecord ||
    (showMouseTracking.value && localTask.value.hasMouseTracking)
  )
})

const enabledFeatures = computed(() => {
  const features = []

  if (props.showEyeTracking && localTask.value.hasEye) {
    features.push({
      key: 'eye',
      label: 'Eye Tracking',
      icon: 'mdi-eye-outline',
    })
  }
  if (localTask.value.hasScreenRecord) {
    features.push({
      key: 'screen',
      label: 'Screen Recording',
      icon: 'mdi-monitor-screenshot',
    })
  }
  if (localTask.value.hasCamRecord) {
    features.push({
      key: 'camera',
      label: 'Camera Recording',
      icon: 'mdi-video-outline',
    })
  }
  if (localTask.value.hasAudioRecord) {
    features.push({
      key: 'audio',
      label: 'Audio Recording',
      icon: 'mdi-microphone-outline',
    })
  }
  if (showMouseTracking.value && localTask.value.hasMouseTracking) {
    features.push({
      key: 'mouse',
      label: 'Mouse Tracking',
      icon: 'mdi-mouse',
    })
  }

  return features
})

const validateStep = () => {
  // Advanced options are always valid (they're optional)
  emit('validate', true)
}

watch(
  () => localTask.value.hasEye,
  (newValue) => {
    if (newValue) {
      localTask.value.hasScreenRecord = true
      localTask.value.hasCamRecord = true
    }
  },
)

watch(
  () => localTask.value.hasScreenRecord,
  (newValue) => {
    if (!newValue && localTask.value.hasEye) {
      localTask.value.hasEye = false
    }
  },
)
watch(
  () => localTask.value.hasCamRecord,
  (newValue) => {
    if (!newValue && localTask.value.hasEye) {
      localTask.value.hasEye = false
    }
  },
)

// Watch for local changes and emit
watch(
  localTask,
  (newValue) => {
    emit('update:modelValue', { ...newValue })
    validateStep()
  },
  { deep: true, immediate: true },
)
</script>

<style scoped>
.task-advanced-options {
  max-width: 100%;
}

.step-header {
  text-align: center;
  padding: 20px;
  background: linear-gradient(135deg, #e8f5e8 0%, #c8e6c9 100%);
  border-radius: 12px;
  border: 1px solid rgba(76, 175, 80, 0.2);
}

.options-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}

.summary-card {
  background: linear-gradient(135deg, #f0f4ff 0%, #e3f2fd 100%);
  border: 1px solid rgba(var(--v-theme-primary), 0.2);
}

/* Responsive adjustments */
@media (min-width: 768px) {
  .options-grid {
    grid-template-columns: 1fr 1fr;
  }
}

@media (max-width: 768px) {
  .step-header {
    padding: 16px;
  }
}
</style>
