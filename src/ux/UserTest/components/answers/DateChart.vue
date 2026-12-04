<template>
  <div class="chart-wrapper-enhanced">
    <Line :key="chartKey" :data="chartData" :options="chartOptions" />
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'
import { Line } from 'vue-chartjs'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  TimeScale,
} from 'chart.js'
import 'chartjs-adapter-date-fns'
import { useDateLocale } from '@/shared/composables/useDateLocale'

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  TimeScale,
)

const props = defineProps({
  rows: {
    type: Array,
    default: () => [],
  },
})

const { intlLocale } = useDateLocale()

const chartKey = ref(0)

const chartData = ref({
  labels: [],
  datasets: [
    {
      label: 'Answers',
      data: [],
      borderColor: '#3B82F6',
      backgroundColor: 'rgba(59, 130, 246, 0.1)',
      pointBackgroundColor: '#3B82F6',
      pointBorderColor: '#FFFFFF',
      pointHoverBackgroundColor: '#1E40AF',
      pointHoverBorderColor: '#FFFFFF',
      pointRadius: 6,
      pointHoverRadius: 8,
      pointBorderWidth: 3,
      borderWidth: 3,
      fill: true,
      tension: 0.4,
    },
  ],
})

const chartOptions = ref({
  responsive: true,
  maintainAspectRatio: false,
  interaction: {
    intersect: false,
    mode: 'index',
  },
  plugins: {
    legend: {
      display: true,
      position: 'top',
      labels: {
        color: '#1F2937',
        usePointStyle: true,
        padding: 20,
        font: {
          size: 14,
          weight: '600',
        },
      },
    },
    tooltip: {
      backgroundColor: '#FFFFFF',
      titleColor: '#1F2937',
      bodyColor: '#1F2937',
      borderColor: '#3B82F6',
      borderWidth: 2,
      cornerRadius: 12,
      displayColors: true,
      padding: 16,
      titleFont: {
        size: 14,
        weight: 'bold',
      },
      bodyFont: {
        size: 13,
      },
      callbacks: {
        title: (tooltipItems) => {
          const dateLabel = tooltipItems[0].label
          return dateLabel
        },
      },
    },
  },
  scales: {
    x: {
      type: 'category',
      title: {
        display: true,
        text: 'Timeline',
        color: '#6B7280',
        font: {
          size: 14,
          weight: '600',
        },
        padding: 20,
      },
      grid: {
        display: true,
        color: 'rgba(59, 130, 246, 0.1)',
        lineWidth: 1,
      },
      ticks: {
        color: '#6B7280',
        font: {
          size: 12,
          weight: '500',
        },
        padding: 10,
      },
    },
    y: {
      display: true,
      title: {
        display: true,
        text: 'Number of Answers',
        color: '#6B7280',
        font: {
          size: 14,
          weight: '600',
        },
        padding: 20,
      },
      beginAtZero: true,
      grid: {
        display: true,
        color: 'rgba(59, 130, 246, 0.1)',
        lineWidth: 1,
      },
      ticks: {
        color: '#6B7280',
        font: {
          size: 12,
          weight: '500',
        },
        stepSize: 1,
        callback: function (value) {
          if (Number.isInteger(value)) {
            return value
          }
        },
        padding: 10,
      },
    },
  },
  elements: {
    line: {
      borderJoinStyle: 'round',
      borderCapStyle: 'round',
    },
  },
})

watch(
  [() => props.rows, intlLocale],
  ([rows, locale]) => {
    const counts = rows.map(([, count]) => count)
    chartData.value.labels = rows.map(([day]) =>
      new Date(day).toLocaleDateString(locale, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        timeZone: 'UTC',
      }),
    )
    chartData.value.datasets[0].data = counts
    chartOptions.value.scales.y.suggestedMax = Math.max(0, ...counts) + 1
    chartKey.value++
  },
  { immediate: true },
)
</script>

<style scoped>
.chart-wrapper-enhanced {
  height: 100%;
  width: 100%;
  position: relative;
  background: linear-gradient(145deg, #ffffff 0%, #f8fafc 100%);
  border-radius: 12px;
}
</style>
