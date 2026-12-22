<template>
  <v-card v-if="test" class="pa-4 mb-0" elevation="3" rounded="lg">
    <!-- Header con icono a la izquierda y título -->
    <div
      class="d-flex align-center mb-4 clickable-header"
      @click="navigateToActivity"
    >
      <v-icon size="24" color="primary" class="header-icon"
        >mdi-timeline-text-outline</v-icon
      >
      <v-card-title class="text-h6 text-primary clickable-title">{{
        $t('Dashboard.cards.recentActivity')
      }}</v-card-title>
    </div>

    <!-- Métrica principal -->
    <div class="main-metric mb-4">
      <div class="metric-subtitle text-caption text-grey-darken-1">
        {{ $t('Dashboard.cards.activities7Days') }}
      </div>
      <div class="metric-value text-h3 font-weight-bold">
        {{ recentActivitiesCount }}
      </div>
      <div
        v-if="activityChange"
        class="metric-change text-caption"
        :class="changeColor"
      >
        {{ activityChange }}
      </div>
    </div>

    <!-- Información adicional -->
    <div class="additional-info">
      <div class="info-subtitle text-caption text-grey-darken-1">
        {{ $t('Dashboard.cards.lastActivity') }}
      </div>
      <div class="info-value text-body-2 font-weight-medium">
        {{ lastActivityTime }}
      </div>
    </div>
  </v-card>
</template>

<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { formatDistanceToNow } from 'date-fns'
import { useDateLocale } from '@/shared/composables/useDateLocale'

const props = defineProps({
  test: {
    type: Object,
    required: true,
  },
})

const emit = defineEmits(['view-all'])
const router = useRouter()
const { t } = useI18n()
const { dateFnsLocale } = useDateLocale()

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

// Open the study's logs: there is no separate activity page
const navigateToActivity = () => {
  if (props.test?.id) {
    router.push(`/heuristic/logs/${props.test.id}`)
  }
}

// Computed properties
const activities = computed(() => {
  const activityList = []

  // Actividades basadas en cooperadores
  if (props.test?.cooperators) {
    props.test.cooperators.forEach((coop) => {
      if (coop.updateDate) {
        activityList.push({
          id: `coop-${coop.userDocId}`,
          title: t('Dashboard.cards.evaluationUpdated'),
          description: `${coop.email} ${t('Dashboard.cards.updatedProgress')}`,
          timeAgo: formatDistanceToNow(new Date(coop.updateDate), {
            addSuffix: true,
            locale: dateFnsLocale.value,
          }),
          color: coop.progress === 100 ? 'success' : 'warning',
          timestamp: new Date(coop.updateDate),
        })
      }

      if (coop.invited && !coop.accepted) {
        activityList.push({
          id: `invite-${coop.userDocId}`,
          title: t('Dashboard.cards.invitationSentTitle'),
          description: `${t('Dashboard.cards.invitationPendingDesc')} ${
            coop.email
          }`,
          timeAgo: t('Dashboard.cards.pendingStatus'),
          color: 'info',
          timestamp: new Date(coop.updateDate || props.test.creationDate),
        })
      }
    })
  }

  // Ordenar por fecha más reciente
  return activityList.sort((a, b) => b.timestamp - a.timestamp)
})

// Activities in the last 7 days and in the 7 days before them
const activityCounts = computed(() => {
  const now = Date.now()
  const counts = { current: 0, previous: 0 }

  activities.value.forEach(({ timestamp }) => {
    const age = now - timestamp.getTime()
    if (age < WEEK_MS) counts.current++
    else if (age < 2 * WEEK_MS) counts.previous++
  })

  return counts
})

const recentActivitiesCount = computed(() => activityCounts.value.current)

// Change compared with the previous 7 days, hidden when there is nothing
// to compare with
const activityChange = computed(() => {
  const { current, previous } = activityCounts.value
  if (previous === 0) return ''

  const change = Math.round(((current - previous) / previous) * 100)
  return change > 0 ? `+${change}%` : `${change}%`
})

const changeColor = computed(() => {
  const { current, previous } = activityCounts.value
  if (current > previous) return 'text-success'
  if (current < previous) return 'text-error'
  return 'text-grey'
})

const lastActivityTime = computed(() => {
  if (activities.value.length === 0) return t('Dashboard.cards.noActivity')
  const lastActivity = activities.value[0]
  return lastActivity.timeAgo
})

// Methods
const viewAll = () => emit('view-all')
</script>

<style scoped>
.main-metric {
  border-bottom: 1px solid rgba(0, 0, 0, 0.05);
  padding-bottom: 16px;
}

.metric-subtitle {
  margin-bottom: 8px;
}

.metric-value {
  line-height: 1;
  margin-bottom: 4px;
}

.metric-change {
  font-weight: 500;
}

.additional-info {
  padding-top: 8px;
}

.info-subtitle {
  margin-bottom: 4px;
}

.info-value {
  color: rgb(var(--v-theme-on-surface));
}

.clickable-header {
  cursor: pointer;
  transition: all 0.2s ease;
}

.clickable-header:hover .header-icon {
  color: rgb(var(--v-theme-secondary)) !important;
}

.clickable-header:hover .clickable-title {
  color: rgb(var(--v-theme-secondary)) !important;
}

.header-icon {
  transition: color 0.2s ease;
}

.clickable-title {
  transition: color 0.2s ease;
}
</style>
