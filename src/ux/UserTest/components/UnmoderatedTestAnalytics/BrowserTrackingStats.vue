<template>
  <v-card
    variant="outlined"
    elevation="2"
    rounded="xl"
    class="pa-4 overflow-y-auto"
  >
    <v-row class="mb-1" align="center" justify="space-between">
      <v-col cols="auto">
        <h3 class="text-h6 font-weight-bold mb-1">
          {{ $t('analytics.browserTracking.title') }}
        </h3>
        <div class="text-body-2 text-grey">
          {{ $t('analytics.browserTracking.subtitle') }}
        </div>
      </v-col>
    </v-row>

    <v-alert
      v-if="error"
      type="error"
      variant="tonal"
      density="compact"
      class="mb-3"
    >
      {{ $t('analytics.browserTracking.loadError') }}
    </v-alert>

    <AnalysisProgressState
      v-if="loading && !signals"
      :title="$t('analytics.browserTracking.loading')"
      :show-queue-message="false"
    />

    <div
      v-else-if="!signals"
      class="text-body-2 text-medium-emphasis py-8 text-center"
    >
      {{ $t('analytics.browserTracking.noData') }}
    </div>

    <template v-else>
      <div class="browser-stats-sections d-flex flex-column">
      <v-row>
        <v-col
          v-for="metric in summaryMetrics"
          :key="metric.key"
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
            <div class="text-h6 font-weight-bold">{{ metric.value }}</div>
            <v-progress-linear
              :model-value="metric.progress"
              :color="metric.color"
              height="6"
              class="mt-2"
              rounded
            />
          </v-card>
        </v-col>
      </v-row>

      <v-card class="pa-4" elevation="2" rounded="xl">
        <h4 class="text-subtitle-1 font-weight-medium mb-1">
          {{ $t('analytics.browserTracking.activity') }}
        </h4>
        <p class="text-body-2 text-medium-emphasis mb-1">
          {{ activityChartCaption }}
        </p>
        <div v-if="hasTimelineChart" class="activity-chart mt-3">
          <Bar
            :data="timelineChartData"
            :options="timelineChartOptions"
          />
        </div>
        <div
          v-else
          class="text-body-2 text-medium-emphasis py-6 text-center"
        >
          {{ $t('analytics.browserTracking.insightNoActivity') }}
        </div>
      </v-card>

      <v-row dense>
        <v-col cols="12" md="6">
          <v-card class="pa-4 h-100" elevation="2" rounded="xl">
            <h4 class="text-subtitle-1 font-weight-medium mb-1">
              {{ $t('analytics.browserTracking.activityDistribution') }}
            </h4>
            <p class="text-body-2 text-medium-emphasis mb-3">
              {{ $t('analytics.browserTracking.activityDistributionHint') }}
            </p>
            <div class="text-caption font-weight-medium mb-2">
              {{ $t('analytics.browserTracking.mixLegend') }}
            </div>
            <div class="distribution-track d-flex rounded-pill overflow-hidden mb-3">
              <span
                v-if="distributionBars[0]?.value"
                class="distribution-segment distribution-segment--moves"
                :style="{ width: `${distributionBars[0].value}%` }"
              />
              <span
                v-if="distributionBars[1]?.value"
                class="distribution-segment distribution-segment--clicks"
                :style="{ width: `${distributionBars[1].value}%` }"
              />
            </div>
            <div
              v-for="bar in distributionBars"
              :key="bar.labelKey"
              class="d-flex align-center justify-space-between text-body-2 mb-2"
            >
              <span class="d-flex align-center ga-2">
                <span
                  class="distribution-dot"
                  :style="{ backgroundColor: bar.color }"
                />
                {{ $t(bar.labelKey) }}
              </span>
              <span class="font-weight-medium">
                {{ bar.count }}
                <span class="text-medium-emphasis">({{ bar.value }}%)</span>
              </span>
            </div>
          </v-card>
        </v-col>

        <v-col cols="12" md="6">
          <v-card class="pa-4 h-100" elevation="2" rounded="xl">
            <h4 class="text-subtitle-1 font-weight-medium mb-3">
              {{ $t('analytics.browserTracking.keyInsights') }}
            </h4>
            <v-alert
              v-for="(insight, index) in insights"
              :key="index"
              :type="insight.type"
              variant="tonal"
              class="rounded-xl mb-2"
              border="start"
              :border-color="insight.color"
              density="comfortable"
            >
              <v-icon class="mr-2" :color="insight.color">{{
                insight.icon
              }}</v-icon>
              <span class="font-weight-medium">{{
                $t(insight.textKey, insight.params)
              }}</span>
            </v-alert>
          </v-card>
        </v-col>
      </v-row>
      </div>
    </template>
  </v-card>
</template>

<script setup>
import { computed } from 'vue'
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
import AnalysisProgressState from '@/ux/UserTest/components/manager/AnalysisProgressState.vue'
import {
  buildActivityTimelineChart,
  buildBrowserTrackingInsights,
  buildBrowserTrackingSummaryMetrics,
  buildInteractionDistributionBars,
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

const props = defineProps({
  signals: { type: Object, default: null },
  loading: { type: Boolean, default: false },
  error: { type: Boolean, default: false },
})

const { t } = useI18n()

const summaryMetrics = computed(() =>
  buildBrowserTrackingSummaryMetrics(props.signals).map((metric) => ({
    key: metric.key,
    label: t(metric.labelKey),
    value:
      metric.key === 'dominant'
        ? `${t(metric.dominantTypeKey)} (${metric.dominantPercent}%)`
        : metric.value,
    progress: metric.progress,
    color: metric.color,
    icon: metric.icon,
  })),
)

const timelineChart = computed(() =>
  buildActivityTimelineChart(props.signals, {
    moves: t('analytics.browserTracking.moves'),
    clicks: t('analytics.browserTracking.clicks'),
  }),
)

const timelineChartData = computed(() => ({
  labels: timelineChart.value.labels,
  datasets: timelineChart.value.datasets,
}))

const hasTimelineChart = computed(
  () => timelineChart.value.labels.length > 0,
)

const activityChartCaption = computed(() => {
  const seconds = timelineChart.value.bucketSeconds ?? 1
  if (seconds <= 1) {
    return t('analytics.browserTracking.activityChartCaptionPerSecond')
  }
  return t('analytics.browserTracking.activityChartCaptionGrouped', {
    seconds,
  })
})

const timelineChartOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { position: 'bottom' },
    tooltip: {
      mode: 'index',
      intersect: false,
    },
  },
  scales: {
    x: {
      title: {
        display: true,
        text: t('analytics.browserTracking.chartAxisTime'),
      },
      grid: { display: false },
      ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 10 },
    },
    y: {
      beginAtZero: true,
      title: {
        display: true,
        text: t('analytics.browserTracking.chartAxisCount'),
      },
      ticks: { stepSize: 1, precision: 0 },
    },
  },
}))

const distributionBars = computed(() => {
  const summary = props.signals?.summary || {}
  const moves = summary.moveCount ?? 0
  const clicks = summary.clickCount ?? 0
  return buildInteractionDistributionBars(props.signals).map((bar, index) => ({
    ...bar,
    count: index === 0 ? moves : clicks,
  }))
})

const insights = computed(() => buildBrowserTrackingInsights(props.signals))
</script>

<style scoped>
.browser-stats-sections {
  gap: 24px;
}

.activity-chart {
  position: relative;
  height: 240px;
}

.distribution-track {
  height: 12px;
  background: rgba(var(--v-border-color), 0.12);
}

.distribution-segment {
  height: 100%;
  min-width: 2px;
  transition: width 0.25s ease;
}

.distribution-segment--moves {
  background: #2196f3;
}

.distribution-segment--clicks {
  background: #fb5c6c;
}

.distribution-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}
</style>