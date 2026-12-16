<template>
  <v-card
    variant="outlined"
    elevation="2"
    rounded="xl"
    class="pa-4 overflow-y-auto"
  >
    <v-row class="mb-4" align="center" justify="space-between">
      <v-col cols="auto">
        <h3 class="text-h5 font-weight-bold mb-1">
          Multimodal Sentiment Analysis
        </h3>
        <div class="text-body-2 text-grey">
          Sentiment, engagement, cognitive load and frustration risk from
          webcam, audio, screen and mouse
        </div>
      </v-col>
      <v-spacer />
      <v-col v-if="hasResults" cols="auto" class="d-flex align-center ga-1">
        <v-btn
          icon="mdi-delete-outline"
          color="error"
          variant="text"
          :disabled="isAnalyzing || deleting"
          :loading="deleting"
          title="Delete multimodal sentiment"
          @click="confirmOpen = true"
        />
        <v-btn
          variant="outlined"
          :disabled="isAnalyzing || deleting"
          :loading="isAnalyzing"
          @click="reanalyze()"
        >
          <span class="sr-only">Re-analyze task</span>
          <v-icon>mdi-refresh</v-icon>
        </v-btn>
      </v-col>
      <v-col cols="auto">
        <v-chip
          :color="statusChipColor"
          variant="flat"
          append-icon="mdi-chart-timeline-variant"
        >
          {{ statusLabel }}
        </v-chip>
      </v-col>
    </v-row>

    <v-row
      v-if="!isAnalyzing && !awaitingQueue && !hasResults"
      justify="center"
      align="center"
      class="my-12"
    >
      <v-col cols="12" md="8" class="text-center">
        <v-icon size="64" color="grey-darken-1" class="mb-3">
          mdi-chart-timeline-variant
        </v-icon>
        <div class="text-body-1 font-weight-medium mb-1">
          Ready to analyze multimodal signals
        </div>
        <div class="text-body-2 text-grey-darken-1 mb-6">
          Processing starts only when you click the button below. This may take
          several minutes.
        </div>
        <v-btn
          color="primary"
          size="large"
          :disabled="!canStartAnalysis"
          @click="startAnalysis()"
        >
          <v-icon start>mdi-play</v-icon>
          Start Multimodal Sentiment Analysis
        </v-btn>
        <div
          v-if="!canStartAnalysis"
          class="mt-3 text-body-2 text-grey-darken-1"
        >
          Webcam, audio, screen recording or mouse tracking, plus session
          identifiers, are required for this task.
        </div>
        <v-alert
          v-if="analysisError"
          type="error"
          variant="tonal"
          class="mt-4 text-left"
        >
          {{ analysisError }}
        </v-alert>
      </v-col>
    </v-row>

    <AnalysisProgressState
      v-else-if="isAnalyzing || awaitingQueue"
      title="Analyzing multimodal signals..."
      :show-queue-message="isAnalyzing"
    />

    <v-row v-else>
      <v-col v-if="analysisError" cols="12">
        <v-alert type="error" variant="tonal">
          {{ analysisError }}
        </v-alert>
      </v-col>

      <v-col cols="12" class="d-flex flex-wrap ga-2">
        <v-chip
          v-for="modality in modalityChips"
          :key="modality.key"
          :color="modality.present ? 'primary' : 'grey'"
          :variant="modality.present ? 'flat' : 'outlined'"
          size="small"
        >
          {{ modality.label }}
        </v-chip>
      </v-col>

      <v-col
        v-for="metric in summaryMetrics"
        :key="metric.label"
        cols="12"
        sm="6"
        md="3"
      >
        <v-card class="pa-4" elevation="2" rounded="xl">
          <div class="d-flex justify-space-between align-center mb-1">
            <span class="font-weight-medium text-grey-darken-1">
              {{ metric.label }}
            </span>
            <v-icon :color="metric.color">{{ metric.icon }}</v-icon>
          </div>
          <div class="text-h6 font-weight-bold text-capitalize">
            {{ metric.value }}
          </div>
        </v-card>
      </v-col>

      <v-col cols="12">
        <v-card class="pa-4" elevation="2" rounded="xl">
          <h4 class="text-subtitle-1 font-weight-medium mb-3">
            Sentiment score over time
          </h4>
          <div class="chart-wrapper">
            <Line :data="lineData" :options="lineOptions" height="220" />
          </div>
        </v-card>
      </v-col>
    </v-row>
  </v-card>

  <ConfirmDialog
    v-model:show="confirmOpen"
    title="Delete multimodal sentiment?"
    message="This action can’t be undone. Multimodal sentiment for this task will be removed."
    confirm-text="Delete"
    cancel-text="Cancel"
    confirm-color="error"
    confirm-icon="mdi-delete"
    icon="mdi-delete-outline"
    icon-color="error"
    type="error"
    :loading="deleting"
    @confirm="confirmDelete"
  />
</template>

<script setup>
import { ref, watch, onMounted, computed } from 'vue'
import { Line } from 'vue-chartjs'
import {
  Chart as ChartJS,
  Title,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
} from 'chart.js'
import { useStore } from 'vuex'
import MultimodalSentimentController from '@/ai/multimodalSentiment/MultimodalSentimentController'
import {
  analyzeMultimodalSentimentTask,
  deleteMultimodalSentiment,
} from '@/app/services/multimodalSentiment/MultimodalSentimentService'
import { watchJobDocument } from '@/app/services/jobs/watchJobDocument'
import { useFinishedJobWatch } from '@/app/services/jobs/useFinishedJobWatch'
import { useInFlightTaskJob } from '@/app/services/jobs/useStudyAnalysisQueue'
import AnalysisProgressState from '@/ux/UserTest/components/manager/AnalysisProgressState.vue'
import ConfirmDialog from '@/shared/components/dialogs/ConfirmDialog.vue'

ChartJS.register(
  Title,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
)

const store = useStore()
const emit = defineEmits(['saved', 'deleted'])
const controller = new MultimodalSentimentController()
const props = defineProps({
  multimodalSentimentDocId: { type: String, default: null },
  testAnswer: { type: Object, default: null },
  selectedTask: { type: Number, default: 0 },
  answersDocId: { type: String, default: '' },
  userDocId: { type: String, default: '' },
  taskId: { type: [String, Number], default: null },
  studyId: { type: String, default: null },
  canAnalyze: { type: Boolean, default: false },
})

const hasResults = ref(false)
const deleting = ref(false)
const confirmOpen = ref(false)
const analysisError = ref(null)
const summaryMetrics = ref([])
const modalityChips = ref([])
const lineData = ref(emptyLineData())

const lineOptions = {
  responsive: true,
  maintainAspectRatio: false,
  scales: {
    y: {
      min: -1,
      max: 1,
      ticks: { stepSize: 0.25 },
      grid: { color: '#E0E0E0' },
    },
  },
  plugins: {
    legend: { display: false },
  },
}

const {
  running: isAnalyzing,
  follow: watchUntilFinished,
  stop: stopWatchingJob,
} = useFinishedJobWatch({
  watchJob: watchJobDocument,
  onFailed(job) {
    analysisError.value =
      job.error || 'Failed to process multimodal sentiment analysis.'
  },
  async onDone(job) {
    const document = job.multimodalSentimentDocId
      ? await controller.getById(job.multimodalSentimentDocId)
      : null
    if (!document) {
      analysisError.value =
        'Multimodal sentiment response did not include a result document.'
      return
    }

    updateUI(document)
    hasResults.value = true
    await store.dispatch('getCurrentTestAnswerDoc')
    emit('saved', {
      answersDocId: props.answersDocId,
      userDocId: props.userDocId,
      taskId: String(props.taskId),
      multimodalSentimentDocId: job.multimodalSentimentDocId,
    })
  },
  onError(err) {
    analysisError.value =
      err?.message || 'Failed to process multimodal sentiment analysis.'
  },
})

const queue = useInFlightTaskJob(
  () => ({
    studyId: props.studyId || store.getters.test?.id,
    type: 'multimodal',
    userDocId: props.userDocId,
    taskId: props.taskId,
  }),
  (job) => followQueuedJob(job),
)
const awaitingQueue = queue.awaitingQueue

const canStartAnalysis = computed(
  () =>
    props.canAnalyze &&
    Boolean(props.answersDocId) &&
    Boolean(props.userDocId) &&
    props.taskId != null &&
    props.taskId !== '',
)

const statusLabel = computed(() => {
  if (isAnalyzing.value) return 'Analyzing...'
  if (hasResults.value) return 'Analysis Complete'
  return 'Waiting to start'
})

const statusChipColor = computed(() => {
  if (isAnalyzing.value) return 'grey'
  if (hasResults.value) return 'primary'
  return 'blue-grey'
})

onMounted(() => {
  loadExistingResults()
})

watch(
  () => [
    props.selectedTask,
    props.taskId,
    props.multimodalSentimentDocId,
    props.testAnswer,
  ],
  () => {
    if (!isAnalyzing.value) {
      loadExistingResults()
    }
  },
  { deep: true },
)

function resolveTaskFromTestAnswer() {
  const tasks = props.testAnswer?.tasks
  if (!tasks || typeof tasks !== 'object') return null

  if (props.taskId != null && props.taskId !== '') {
    const byTaskId = tasks[props.taskId] ?? tasks[String(props.taskId)]
    if (byTaskId) return byTaskId
  }

  return tasks[props.selectedTask] ?? tasks[String(props.selectedTask)] ?? null
}

function resolveDocId() {
  if (props.multimodalSentimentDocId) return props.multimodalSentimentDocId
  const task = resolveTaskFromTestAnswer()
  return task?.multimodalSentimentDocId || null
}

function resetResultsUi() {
  hasResults.value = false
  analysisError.value = null
  summaryMetrics.value = []
  modalityChips.value = []
  lineData.value = emptyLineData()
}

async function loadExistingResults() {
  const docId = resolveDocId()
  if (!docId) {
    if (isAnalyzing.value) return
    resetResultsUi()
    return
  }

  try {
    const document = await controller.getById(docId)
    if (isAnalyzing.value) return
    if (document) {
      updateUI(document)
      hasResults.value = true
      analysisError.value = null
      return
    }
  } catch (err) {
    console.error('Failed to load multimodal sentiment document:', err)
  }

  if (isAnalyzing.value) return
  resetResultsUi()
}

async function confirmDelete() {
  const docId = resolveDocId()
  if (!docId) {
    analysisError.value = 'No multimodal sentiment document to delete.'
    confirmOpen.value = false
    return
  }

  deleting.value = true
  try {
    const result = await deleteMultimodalSentiment({
      multimodalSentimentDocId: docId,
      studyId: props.studyId || undefined,
    })
    resetResultsUi()
    confirmOpen.value = false
    await store.dispatch('getCurrentTestAnswerDoc')
    emit('deleted', result)
  } catch (err) {
    analysisError.value =
      err?.message || 'Failed to delete multimodal sentiment analysis.'
    confirmOpen.value = false
  } finally {
    deleting.value = false
  }
}

function followQueuedJob(job) {
  hasResults.value = false
  analysisError.value = null
  watchUntilFinished(job.id, job.jobId)
}

async function reanalyze() {
  if (!canStartAnalysis.value) {
    analysisError.value =
      'Missing session identifiers or media recordings for this task.'
    return
  }

  isAnalyzing.value = true
  analysisError.value = null
  stopWatchingJob()

  try {
    const docId = resolveDocId()
    if (docId) {
      await deleteMultimodalSentiment({
        multimodalSentimentDocId: docId,
        studyId: props.studyId || undefined,
      })
      resetResultsUi()
      await store.dispatch('getCurrentTestAnswerDoc')
    }
  } catch (err) {
    isAnalyzing.value = false
    analysisError.value =
      err?.message || 'Failed to delete multimodal sentiment analysis.'
    return
  }

  await startAnalysis()
}

async function startAnalysis() {
  if (!canStartAnalysis.value) {
    analysisError.value =
      'Missing session identifiers or media recordings for this task.'
    return
  }

  isAnalyzing.value = true
  analysisError.value = null
  stopWatchingJob()

  try {
    const queued = await analyzeMultimodalSentimentTask({
      answersDocId: props.answersDocId,
      userDocId: props.userDocId,
      taskId: String(props.taskId),
      studyId: props.studyId || undefined,
    })

    queue.claim(queued.jobDocId)
    watchUntilFinished(queued.jobDocId, queued.jobId)
  } catch (err) {
    isAnalyzing.value = false
    console.error('Multimodal sentiment analysis failed:', err.message || err)
    analysisError.value =
      err?.message || 'Failed to process multimodal sentiment analysis.'
  }
}

function updateUI(document) {
  const timeline = Array.isArray(document.fusedTimeline)
    ? document.fusedTimeline
    : Array.isArray(document.timeline)
      ? document.timeline
      : []
  const aggregates = document.aggregates || {}
  summaryMetrics.value = [
    {
      label: 'Sentiment',
      value: dominantSentiment(timeline, aggregates),
      color: 'deep-purple',
      icon: 'mdi-emoticon-outline',
    },
    {
      label: 'Engagement',
      value:
        aggregates.engagementMode ||
        dominantLabel(timeline, (window) => window.signals?.engagement),
      color: 'teal',
      icon: 'mdi-account-heart-outline',
    },
    {
      label: 'Cognitive load',
      value:
        aggregates.cognitiveLoadMode ||
        dominantLabel(
          timeline,
          (window) =>
            window.signals?.cognitive_load ?? window.signals?.cognitiveLoad,
        ),
      color: 'indigo',
      icon: 'mdi-brain',
    },
    {
      label: 'Frustration risk',
      value:
        aggregates.frustrationRiskMode ||
        dominantLabel(
          timeline,
          (window) =>
            window.signals?.frustration_risk ?? window.signals?.frustrationRisk,
        ),
      color: 'orange',
      icon: 'mdi-alert-outline',
    },
  ]

  if (aggregates.clickCount != null) {
    summaryMetrics.value.push({
      label: 'Clicks',
      value: String(aggregates.clickCount),
      color: 'blue-grey',
      icon: 'mdi-cursor-default-click-outline',
    })
  }
  if (aggregates.pausesBeforeClick != null) {
    summaryMetrics.value.push({
      label: 'Pauses before click',
      value: String(aggregates.pausesBeforeClick),
      color: 'blue-grey',
      icon: 'mdi-timer-sand',
    })
  }

  const present = document.modalitiesPresent || {}
  modalityChips.value = [
    { key: 'webcam', label: 'Webcam', present: Boolean(present.webcam) },
    { key: 'audio', label: 'Audio', present: Boolean(present.audio) },
    { key: 'screen', label: 'Screen', present: Boolean(present.screen) },
    {
      key: 'mouse',
      label: 'Mouse',
      present: Boolean(present.mouseTracking ?? present.mouse),
    },
  ]

  lineData.value = {
    labels: timeline.map((window) =>
      formatWindowLabel(window.window_start ?? window.windowStart),
    ),
    datasets: [
      {
        label: 'Sentiment score',
        data: timeline.map((window) => {
          const score =
            window.signals?.sentiment_score ?? window.signals?.sentimentScore
          return Number.isFinite(Number(score)) ? Number(score) : null
        }),
        borderColor: '#673ab7',
        backgroundColor: 'rgba(103, 58, 183, 0.12)',
        borderWidth: 2,
        tension: 0.25,
        spanGaps: true,
        fill: true,
        pointRadius: 2,
      },
    ],
  }
}

function dominantSentiment(timeline, aggregates) {
  const distribution = aggregates.sentimentDistribution
  if (distribution && typeof distribution === 'object') {
    const ranked = ['positive', 'negative', 'neutral', 'unknown']
      .map((key) => [key, Number(distribution[key]) || 0])
      .sort((left, right) => right[1] - left[1])
    if (ranked[0][1] > 0) return ranked[0][0]
  }
  return dominantLabel(timeline, (window) => window.signals?.sentiment)
}

function dominantLabel(timeline, read) {
  const counts = new Map()
  for (const window of timeline) {
    const value = read(window)
    if (value == null || value === 'unknown') continue
    counts.set(value, (counts.get(value) || 0) + 1)
  }
  if (counts.size === 0) return 'unknown'
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0]
}

function formatWindowLabel(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0))
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return `${minutes}:${String(rest).padStart(2, '0')}`
}

function emptyLineData() {
  return {
    labels: [],
    datasets: [
      {
        label: 'Sentiment score',
        data: [],
        borderColor: '#673ab7',
        backgroundColor: 'rgba(103, 58, 183, 0.12)',
        borderWidth: 2,
        fill: true,
      },
    ],
  }
}
</script>

<style scoped>
.chart-wrapper {
  width: 100%;
  height: 220px;
}
</style>
