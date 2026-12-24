<template>
  <div class="browser-analytics">
    <v-card v-if="trackingTasks.length > 1" class="mb-4 pa-4 elevation-0">
      <div class="text-subtitle-2 font-weight-medium mb-2">
        {{ $t('analytics.browserTracking.task') }}
      </div>
      <v-chip-group v-model="selectedTaskIndex">
        <v-chip
          v-for="task in trackingTasks"
          :key="task.index"
          :value="task.index"
          size="small"
          variant="tonal"
          color="primary"
        >
          {{ task.name }}
        </v-chip>
      </v-chip-group>
    </v-card>

    <v-alert
      v-if="!trackingTasks.length"
      type="info"
      variant="tonal"
      density="compact"
    >
      {{ $t('analytics.browserTracking.noTasks') }}
    </v-alert>

    <template v-else>
      <v-row dense class="mb-2">
        <v-col cols="12" sm="6">
          <v-card variant="outlined" class="h-100">
            <v-card-title class="text-subtitle-2 font-weight-medium pa-3">
              {{ $t('analytics.browserTracking.comparison') }}
            </v-card-title>
            <v-card-text class="pa-3">
              <Bar
                :data="comparisonChartData"
                :options="chartOptions"
                height="240"
              />
            </v-card-text>
          </v-card>
        </v-col>
        <v-col cols="12" sm="6">
          <v-card variant="outlined" class="h-100">
            <v-card-title class="text-subtitle-2 font-weight-medium pa-3">
              {{ $t('analytics.browserTracking.durationDistribution') }}
            </v-card-title>
            <v-card-text class="pa-3">
              <Bar
                :data="durationChartData"
                :options="chartOptions"
                height="240"
              />
            </v-card-text>
          </v-card>
        </v-col>
      </v-row>

      <v-card variant="outlined">
        <v-card-title class="text-subtitle-2 font-weight-medium pa-3">
          {{ $t('analytics.browserTracking.individual') }}
        </v-card-title>
        <v-data-table
          :headers="headers"
          :items="rows"
          :items-per-page="10"
          class="elevation-0"
        />
      </v-card>
    </template>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useStore } from 'vuex'
import { useI18n } from 'vue-i18n'
import { Bar } from 'vue-chartjs'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  BarController,
  Title,
  Tooltip,
  Legend,
} from 'chart.js'
import { formatTime } from '@/shared/utils/timeUtils'
import {
  buildComparisonChartData,
  buildDurationChartData,
  collectTaskSummaries,
} from '@/ux/UserTest/utils/browserTrackingData'

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  BarController,
  Title,
  Tooltip,
  Legend,
)

const { t } = useI18n()
const store = useStore()

const userTasks = computed(
  () => store.getters.test?.testStructure?.userTasks || [],
)
const answers = computed(() => store.getters.visibleUserAnswers || {})

const trackingTasks = computed(() =>
  userTasks.value
    .map((task, index) => ({
      task,
      index,
      name: task.taskName || `${t('analytics.browserTracking.task')} ${index + 1}`,
    }))
    .filter(({ task }) => task?.hasMouseTracking),
)

const selectedTaskIndex = ref(0)
const activeTaskIndex = computed(() => {
  const selected = Number(selectedTaskIndex.value)
  return trackingTasks.value.some((task) => task.index === selected)
    ? selected
    : trackingTasks.value[0]?.index ?? 0
})

const rows = computed(() =>
  collectTaskSummaries(answers.value, activeTaskIndex.value),
)

const headers = computed(() => [
  {
    title: t('analytics.browserTracking.participant'),
    key: 'name',
  },
  {
    title: t('analytics.browserTracking.duration'),
    key: 'durationMs',
    value: (row) => formatTime(row.durationMs / 1000),
  },
  {
    title: t('analytics.browserTracking.moves'),
    key: 'moveCount',
  },
  {
    title: t('analytics.browserTracking.clicks'),
    key: 'clickCount',
  },
])

const comparisonChartData = computed(() =>
  buildComparisonChartData(rows.value, {
    moves: t('analytics.browserTracking.moves'),
    clicks: t('analytics.browserTracking.clicks'),
  }),
)
const durationChartData = computed(() =>
  buildDurationChartData(
    rows.value.map((row) => row.durationMs),
    { participants: t('analytics.browserTracking.participants') },
  ),
)
const chartOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  scales: {
    x: { grid: { display: false } },
    y: { beginAtZero: true, ticks: { stepSize: 1 } },
  },
  plugins: { legend: { position: 'bottom' } },
}))
</script>
