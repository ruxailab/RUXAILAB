<template>
  <v-card elevation="2" style="border-radius: 12px" class="h-100 pa-6">
    <div class="d-flex justify-space-between align-start ga-3 mb-4">
      <div class="min-w-0">
        <h4 class="font-weight-bold">{{ t('analytics.aiSummary.title') }}</h4>
        <div class="text-caption text-medium-emphasis text-truncate">
          {{ scopeLabel }}
        </div>
      </div>
      <v-btn
        v-if="!isGenerating"
        color="primary"
        size="small"
        :variant="summary ? 'tonal' : 'flat'"
        prepend-icon="mdi-creation"
        :disabled="!canGenerate"
        :loading="requesting"
        @click="generate"
      >
        {{
          summary
            ? t('analytics.aiSummary.regenerate')
            : t('analytics.aiSummary.generate')
        }}
      </v-btn>
    </div>

    <v-skeleton-loader v-if="!summaryReady" type="paragraph, paragraph" />

    <template v-else>
      <v-alert
        v-if="isGenerating"
        type="info"
        variant="tonal"
        density="comfortable"
        class="mb-4 text-body-2"
      >
        <template #prepend>
          <v-progress-circular indeterminate size="20" width="2" />
        </template>
        {{ t('analytics.aiSummary.generating') }}
      </v-alert>

      <v-alert
        v-if="requestError"
        type="error"
        variant="tonal"
        density="comfortable"
        class="mb-4 text-body-2"
        closable
        @click:close="requestError = ''"
      >
        {{ requestError }}
      </v-alert>

      <v-alert
        v-else-if="showJobFailure"
        type="error"
        variant="tonal"
        density="comfortable"
        class="mb-4 text-body-2"
      >
        {{ t('analytics.aiSummary.failed') }}
      </v-alert>

      <v-alert
        v-if="loadError"
        type="error"
        variant="tonal"
        density="comfortable"
        class="mb-4 text-body-2"
      >
        {{ t('analytics.aiSummary.loadError') }}
      </v-alert>

      <v-alert
        v-if="staleMessage && !isGenerating"
        type="warning"
        variant="tonal"
        density="comfortable"
        class="mb-4 text-body-2"
      >
        {{ staleMessage }}
      </v-alert>

      <template v-if="summary">
        <p class="text-body-2 mb-4">{{ summary.overview }}</p>

        <div class="findings-scroll">
          <div
            v-for="(finding, index) in summary.findings || []"
            :key="`finding-${index}`"
            class="finding py-3"
          >
            <div class="d-flex align-center ga-2 mb-1 flex-wrap">
              <v-chip
                size="x-small"
                variant="tonal"
                :color="categoryMeta(finding.category).color"
                :prepend-icon="categoryMeta(finding.category).icon"
              >
                {{ categoryLabel(finding.category) }}
              </v-chip>
              <span class="font-weight-medium text-body-2">
                {{ finding.title }}
              </span>
            </div>
            <div class="text-body-2 text-medium-emphasis">
              {{ finding.detail }}
            </div>
            <blockquote
              v-for="(item, itemIndex) in finding.evidence || []"
              :key="`evidence-${index}-${itemIndex}`"
              class="evidence mt-2"
            >
              <div class="text-body-2">
                {{ t('analytics.aiSummary.quote', { text: item.quote }) }}
              </div>
              <div class="text-caption text-medium-emphasis">
                {{ evidenceSource(item) }}
              </div>
            </blockquote>
          </div>
        </div>

        <div v-if="summary.limitations" class="mt-4">
          <div class="text-caption font-weight-bold text-uppercase mb-1">
            {{ t('analytics.aiSummary.limitations') }}
          </div>
          <div class="text-body-2 text-medium-emphasis">
            {{ summary.limitations }}
          </div>
        </div>

        <div class="text-caption text-medium-emphasis mt-4">
          {{ generatedMeta }}
        </div>
        <div v-if="taskFiltered" class="text-caption text-medium-emphasis">
          {{ t('analytics.aiSummary.coversAllTasks') }}
        </div>

        <v-alert
          type="info"
          variant="tonal"
          density="comfortable"
          class="text-body-2 mt-4"
        >
          {{ t('analytics.aiSummary.disclaimer') }}
        </v-alert>
      </template>

      <p
        v-else-if="!isGenerating"
        class="text-body-2 text-medium-emphasis mb-0"
      >
        {{
          hasTranscriptions
            ? t('analytics.aiSummary.empty')
            : t('analytics.aiSummary.noTranscriptions')
        }}
      </p>
    </template>
  </v-card>
</template>

<script setup>
import { computed, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { requestTranscriptionSummary } from '@/app/services/transcription/TranscriptionService'
import { watchTranscriptionSummary } from '@/ai/transcriptions/watchTranscriptionSummary'
import { isPendingJob } from '@/app/services/jobs/useStudyAnalysisQueue'

const SUMMARY_JOB_TYPE = 'transcriptionSummary'
const TRANSCRIPTION_JOB_TYPE = 'transcription'
const SETTLED_STATUSES = new Set(['done', 'failed', 'cancelled'])
const ERROR_REASONS = new Set([
  'noTranscriptions',
  'incompatibleStudy',
  'permissionDenied',
  'modelNotConfigured',
])
// Matches the server, which starts a new job once a pending one is this old.
const STALLED_JOB_MS = 30 * 60 * 1000

const CATEGORY_META = {
  pain_point: { icon: 'mdi-alert-circle-outline', color: 'error' },
  confusion: { icon: 'mdi-help-circle-outline', color: 'warning' },
  positive: { icon: 'mdi-thumb-up-outline', color: 'success' },
  suggestion: { icon: 'mdi-lightbulb-on-outline', color: 'info' },
  other: { icon: 'mdi-dots-horizontal-circle-outline', color: 'grey' },
}

const props = defineProps({
  answersDocId: { type: String, default: null },
  studyId: { type: String, default: null },
  userDocId: { type: String, default: null },
  jobs: { type: Array, default: () => [] },
  transcriptionIds: { type: Array, default: () => [] },
  participantNames: { type: Object, default: () => ({}) },
  taskNames: { type: Object, default: () => ({}) },
  taskFiltered: { type: Boolean, default: false },
})

const { t, locale } = useI18n()

const summary = ref(null)
const summaryReady = ref(false)
const loadError = ref(false)
const requesting = ref(false)
const requestError = ref('')
const awaitedJobId = ref(null)
const now = ref(Date.now())
let stopWatching = null
const clock = setInterval(() => {
  now.value = Date.now()
}, 60 * 1000)

const toMillis = (value) => {
  if (!value) return 0
  if (typeof value.toMillis === 'function') return value.toMillis()
  if (typeof value.seconds === 'number') return value.seconds * 1000
  const time = new Date(value).getTime()
  return Number.isNaN(time) ? 0 : time
}

watch(
  () => [props.answersDocId, props.userDocId],
  ([answersDocId, userDocId]) => {
    stopWatching?.()
    stopWatching = null
    summary.value = null
    loadError.value = false
    requestError.value = ''
    awaitedJobId.value = null

    if (!answersDocId) {
      summaryReady.value = true
      return
    }

    summaryReady.value = false
    stopWatching = watchTranscriptionSummary(
      { answersDocId, userDocId: userDocId || null },
      (data) => {
        summary.value = data
        summaryReady.value = true
      },
      (error) => {
        console.error('Failed to load the transcription summary:', error)
        loadError.value = true
        summaryReady.value = true
      },
    )
  },
  { immediate: true },
)

onUnmounted(() => {
  stopWatching?.()
  clearInterval(clock)
})

const isStalledJob = (job) => {
  const updatedAt = toMillis(job?.updatedAt)
  return (
    isPendingJob(job) && updatedAt > 0 && now.value - updatedAt >= STALLED_JOB_MS
  )
}

const isActiveJob = (job) => isPendingJob(job) && !isStalledJob(job)

const scopeJobs = computed(() =>
  props.jobs
    .filter(
      (job) =>
        job?.type === SUMMARY_JOB_TYPE &&
        job.answersDocId === props.answersDocId &&
        (job.userDocId || null) === (props.userDocId || null),
    )
    .sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt)),
)

const latestJob = computed(() => scopeJobs.value[0] || null)

const awaitedJobSettled = computed(() => {
  if (!awaitedJobId.value) return true
  const job = props.jobs.find(
    (item) => (item.jobId || item.id) === awaitedJobId.value,
  )
  return Boolean(job && (SETTLED_STATUSES.has(job.status) || isStalledJob(job)))
})

const isGenerating = computed(
  () =>
    requesting.value ||
    !awaitedJobSettled.value ||
    (latestJob.value ? isActiveJob(latestJob.value) : false),
)

const hasTranscriptions = computed(() => props.transcriptionIds.length > 0)

const canGenerate = computed(
  () => Boolean(props.answersDocId) && hasTranscriptions.value,
)

const showJobFailure = computed(() => {
  const job = latestJob.value
  if (!job || isGenerating.value) return false
  if (job.status !== 'failed' && !isStalledJob(job)) return false
  if (!summary.value) return true
  return toMillis(job.updatedAt) > toMillis(summary.value.generatedAt)
})

// Re-transcribing a task overwrites the same transcription id.
const hasNewerTranscription = computed(() => {
  const generatedAt = toMillis(summary.value?.generatedAt)
  const ids = new Set(props.transcriptionIds.map(String))
  return props.jobs.some(
    (job) =>
      job?.type === TRANSCRIPTION_JOB_TYPE &&
      job.status === 'done' &&
      ids.has(String(job.transcriptionId)) &&
      toMillis(job.updatedAt) > generatedAt,
  )
})

const hasChangedTranscriptions = computed(() => {
  const stored = new Set((summary.value.transcriptionIds || []).map(String))
  const current = new Set(props.transcriptionIds.map(String))
  return (
    stored.size !== current.size ||
    [...current].some((id) => !stored.has(id)) ||
    hasNewerTranscription.value
  )
})

const isOtherLanguage = computed(() => {
  const language = locale.value.toLowerCase().split(/[-_]/)[0]
  return Boolean(summary.value?.locale) && summary.value.locale !== language
})

const staleMessage = computed(() => {
  if (!summary.value) return ''
  if (hasChangedTranscriptions.value) return t('analytics.aiSummary.stale')
  return isOtherLanguage.value ? t('analytics.aiSummary.staleLanguage') : ''
})

const participantName = (userDocId) =>
  props.participantNames[userDocId] ||
  t('analytics.aiSummary.unknownParticipant')

const scopeLabel = computed(() =>
  props.userDocId
    ? t('analytics.aiSummary.scopeParticipant', {
        name: participantName(props.userDocId),
      })
    : t('analytics.aiSummary.scopeStudy'),
)

const categoryMeta = (category) =>
  CATEGORY_META[category] || CATEGORY_META.other

const categoryLabel = (category) =>
  t(
    `analytics.aiSummary.categories.${CATEGORY_META[category] ? category : 'other'}`,
  )

const formatTime = (seconds) => {
  const total = Math.max(0, Math.floor(Number(seconds) || 0))
  const minutes = String(Math.floor(total / 60)).padStart(2, '0')
  return `${minutes}:${String(total % 60).padStart(2, '0')}`
}

const evidenceSource = (item) => {
  const parts = []
  if (!props.userDocId) parts.push(participantName(item.userDocId))
  const index = Number(item.taskId)
  parts.push(
    props.taskNames[item.taskId] ||
      t('analytics.aiSummary.taskFallback', {
        number: Number.isInteger(index) ? index + 1 : item.taskId,
      }),
  )
  if (item.time != null) parts.push(formatTime(item.time))
  return parts.join(' · ')
}

const generatedMeta = computed(() => {
  const millis = toMillis(summary.value?.generatedAt)
  const date = millis
    ? new Date(millis).toLocaleString(locale.value)
    : t('analytics.aiSummary.justNow')
  return t('analytics.aiSummary.generatedMeta', {
    date,
    model: summary.value?.model || '—',
  })
})

const requestErrorMessage = (error) => {
  const reason = error?.details?.reason
  return t(
    `analytics.aiSummary.errors.${ERROR_REASONS.has(reason) ? reason : 'generic'}`,
  )
}

const generate = async () => {
  if (!canGenerate.value || isGenerating.value) return
  requesting.value = true
  requestError.value = ''

  try {
    const result = await requestTranscriptionSummary({
      answersDocId: props.answersDocId,
      ...(props.studyId ? { studyId: props.studyId } : {}),
      ...(props.userDocId ? { userDocId: props.userDocId } : {}),
      locale: locale.value,
    })
    awaitedJobId.value = result?.jobId || null
  } catch (error) {
    console.error('Failed to request the transcription summary:', error)
    requestError.value = requestErrorMessage(error)
  } finally {
    requesting.value = false
  }
}
</script>

<style scoped>
.min-w-0 {
  min-width: 0;
}

.findings-scroll {
  max-height: 420px;
  overflow-y: auto;
}

.finding + .finding {
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.evidence {
  border-left: 3px solid rgba(var(--v-theme-primary), 0.4);
  padding-left: 10px;
  margin: 0;
}
</style>
