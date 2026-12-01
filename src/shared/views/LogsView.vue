<template>
  <v-container fluid class="logs-page">
    <div class="logs-shell">
      <header class="study-context">
        <div class="study-context__icon" aria-hidden="true">
          <v-icon size="30">mdi-text-box-search-outline</v-icon>
        </div>
        <div class="study-context__copy">
          <div class="study-context__eyebrow">
            {{ $t('LogExplorer.title') }}
          </div>
          <h1>{{ studyTitle }}</h1>
          <p>{{ $t('LogExplorer.subtitle') }}</p>
          <div class="study-context__chips">
            <span class="context-chip">
              <v-icon size="15">{{ studyTypeIcon }}</v-icon>
              {{ studyTypeLabel }}
            </span>
            <span v-if="totalCount !== null" class="context-chip">
              <v-icon size="15">mdi-format-list-bulleted</v-icon>
              {{
                $t(
                  'LogExplorer.events',
                  { count: totalCount.toLocaleString() },
                  totalCount,
                )
              }}
            </span>
          </div>
        </div>
        <div class="study-context__time">
          <v-icon size="18">mdi-clock-outline</v-icon>
          <span>{{ $t('LogExplorer.timesShownIn', { timezone }) }}</span>
        </div>
      </header>

      <div class="delivery-notice" role="status">
        <v-icon size="20" aria-hidden="true">mdi-information-outline</v-icon>
        <span>
          {{ $t('LogExplorer.deliveryNotice') }}
        </span>
      </div>

      <div class="view-switch">
        <v-btn-toggle
          v-model="viewMode"
          mandatory
          density="comfortable"
          variant="outlined"
          divided
          :aria-label="$t('LogExplorer.logView')"
        >
          <v-btn value="overview" prepend-icon="mdi-view-dashboard-outline">
            {{ $t('LogExplorer.overview') }}
          </v-btn>
          <v-btn value="events" prepend-icon="mdi-format-list-bulleted">
            {{ $t('LogExplorer.allEvents') }}
          </v-btn>
          <v-btn value="timeline" prepend-icon="mdi-timeline-text-outline">
            {{ $t('LogExplorer.participantTimeline') }}
          </v-btn>
        </v-btn-toggle>
      </div>

      <StudyLogOverview
        v-if="viewMode === 'overview'"
        :study-id="id"
        :event-presentation="eventPresentation"
        @filter="showFilteredEvents"
        @select="selectedEvent = $event"
      />

      <section
        v-if="viewMode === 'timeline'"
        class="events-surface timeline-surface"
        :aria-label="$t('LogExplorer.participantTimeline')"
      >
        <div class="events-toolbar">
          <v-autocomplete
            v-model="timelineParticipant"
            :items="participantLabels"
            :label="$t('LogExplorer.participant')"
            prepend-inner-icon="mdi-account-outline"
            density="compact"
            variant="outlined"
            hide-details
            class="timeline-participant"
            @update:search="searchTimelineParticipants"
          />
          <v-btn
            prepend-icon="mdi-refresh"
            variant="outlined"
            size="small"
            :loading="timelineLoading"
            :disabled="!timelineParticipant"
            @click="loadTimeline"
          >
            {{ $t('LogExplorer.refresh') }}
          </v-btn>
        </div>
        <v-progress-linear
          v-if="timelineLoading"
          indeterminate
          color="secondary"
        />
        <p v-if="timelineError" class="timeline-error" role="alert">
          {{ timelineError }}
        </p>
        <ParticipantTimeline
          v-else-if="timeline"
          :timeline="timeline"
          :event-presentation="eventPresentation"
          :format-clock="formatClock"
          :format-date-time="formatDateTime"
          :task-type-label="formatTaskType"
          :media-type-label="mediaTypeShortLabel"
          @select="selectedEvent = $event"
        />
        <div v-else-if="!timelineLoading" class="empty-logs">
          <div class="empty-logs__icon">
            <v-icon size="34">mdi-timeline-text-outline</v-icon>
          </div>
          <h3>{{ $t('LogExplorer.noParticipantSelected') }}</h3>
          <p>{{ $t('LogExplorer.chooseParticipant') }}</p>
        </div>
      </section>

      <section
        v-if="viewMode === 'events'"
        class="filter-surface"
        aria-labelledby="log-filter-heading"
      >
        <div class="surface-heading">
          <h2 id="log-filter-heading">{{ $t('LogExplorer.filters') }}</h2>
          <span v-if="activeFilterCount" class="filter-count">
            {{ $t('LogExplorer.activeFilters', { count: activeFilterCount }) }}
          </span>
          <v-btn
            class="mobile-filter-toggle"
            variant="text"
            size="small"
            :prepend-icon="
              filtersExpanded ? 'mdi-chevron-up' : 'mdi-tune-variant'
            "
            :aria-expanded="filtersExpanded"
            @click="filtersExpanded = !filtersExpanded"
          >
            {{
              filtersExpanded ? $t('LogExplorer.hide') : $t('LogExplorer.show')
            }}
          </v-btn>
        </div>

        <div v-show="filtersExpanded" class="filter-layout">
          <fieldset class="filter-group filter-group--primary">
            <legend>{{ $t('LogExplorer.activity') }}</legend>
            <div class="primary-filter-grid">
              <v-autocomplete
                v-model="draft.participantLabel"
                :items="participantLabels"
                :label="$t('LogExplorer.participant')"
                prepend-inner-icon="mdi-account-outline"
                clearable
                density="compact"
                variant="outlined"
                hide-details="auto"
                @update:search="searchFilterParticipants"
              />
              <v-select
                v-model="draft.eventType"
                :items="eventTypes"
                item-title="title"
                item-value="value"
                :label="$t('LogExplorer.eventType')"
                prepend-inner-icon="mdi-shape-outline"
                clearable
                density="compact"
                variant="outlined"
                hide-details="auto"
              />
              <v-select
                v-model="draft.level"
                :items="levels"
                :label="$t('LogExplorer.level')"
                prepend-inner-icon="mdi-alert-circle-outline"
                clearable
                density="compact"
                variant="outlined"
                hide-details="auto"
              />
              <v-select
                v-model="draft.source"
                :items="sources"
                item-title="title"
                item-value="value"
                :label="$t('LogExplorer.source')"
                prepend-inner-icon="mdi-source-branch"
                clearable
                density="compact"
                variant="outlined"
                hide-details="auto"
              />
            </div>
          </fieldset>

          <div class="filter-lower-row">
            <fieldset class="filter-group filter-group--dates">
              <legend>{{ $t('LogExplorer.dateRange') }}</legend>
              <div class="date-filter-grid">
                <v-text-field
                  v-model="draft.startDate"
                  type="date"
                  :label="$t('LogExplorer.fromDate')"
                  density="compact"
                  variant="outlined"
                  hide-details="auto"
                />
                <v-text-field
                  v-model="draft.endDate"
                  type="date"
                  :label="$t('LogExplorer.throughDate')"
                  density="compact"
                  variant="outlined"
                  hide-details="auto"
                />
              </div>
            </fieldset>

            <div class="filter-actions">
              <v-btn
                color="primary"
                prepend-icon="mdi-filter-outline"
                :loading="loading"
                @click="applyFilters"
              >
                {{ $t('LogExplorer.applyFilters') }}
              </v-btn>
              <v-btn
                variant="text"
                :disabled="loading || !hasDraftFilters"
                @click="clearFilters"
              >
                {{ $t('LogExplorer.clear') }}
              </v-btn>
            </div>
          </div>
        </div>
      </section>

      <v-alert
        v-if="errorMessage"
        type="error"
        variant="tonal"
        density="compact"
        class="logs-error"
      >
        {{ errorMessage }}
      </v-alert>

      <section
        v-if="viewMode === 'events'"
        class="events-surface"
        aria-labelledby="log-events-heading"
      >
        <div class="events-toolbar">
          <div class="events-title-row">
            <h2 id="log-events-heading">
              {{ $t('LogExplorer.recordedActivity') }}
            </h2>
            <span class="range-label">{{ visibleRange }}</span>
          </div>
          <div class="refresh-area">
            <span v-if="updatedAt" class="updated-at">
              {{ $t('LogExplorer.updatedAt', { time: formatTime(updatedAt) }) }}
            </span>
            <v-btn
              prepend-icon="mdi-refresh"
              variant="outlined"
              size="small"
              :loading="loading"
              @click="refresh"
            >
              {{ $t('LogExplorer.refresh') }}
            </v-btn>
            <LogExportDialog
              :study-id="id"
              :filters="appliedFilters"
              :filter-count="activeFilterCount"
            />
          </div>
        </div>

        <v-progress-linear v-if="loading" indeterminate color="secondary" />

        <template v-if="currentEvents.length">
          <div v-if="!smAndDown" class="table-scroll">
            <table class="log-table">
              <colgroup>
                <col class="occurrence-column" />
                <col class="participant-column" />
                <col class="event-column" />
                <col class="level-column" />
                <col class="open-column" />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">{{ $t('LogExplorer.occurrence') }}</th>
                  <th scope="col">{{ $t('LogExplorer.participant') }}</th>
                  <th scope="col">{{ $t('LogExplorer.event') }}</th>
                  <th scope="col">{{ $t('LogExplorer.level') }}</th>
                  <th scope="col">
                    <span class="sr-only">{{
                      $t('LogExplorer.openDetails')
                    }}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="event in currentEvents"
                  :key="event.rowKey"
                  tabindex="0"
                  role="button"
                  class="log-row"
                  :class="`log-row--${event.level || 'info'}`"
                  :aria-label="eventAriaLabel(event)"
                  @click="selectedEvent = event"
                  @keyup.enter="selectedEvent = event"
                  @keyup.space.prevent="selectedEvent = event"
                >
                  <td class="occurrence-cell">
                    <span>{{ formatDate(event.occurredAt) }}</span>
                    <strong>{{ formatClock(event.occurredAt) }}</strong>
                  </td>
                  <td>
                    <span
                      class="participant-token"
                      :class="participantTone(event.participantLabel)"
                    >
                      <span
                        class="participant-token__anchor"
                        aria-hidden="true"
                      >
                        {{ participantNumber(event.participantLabel) }}
                      </span>
                      <span class="participant-token__label">
                        {{ event.participantLabel }}
                      </span>
                    </span>
                  </td>
                  <td class="message-cell">
                    <div>{{ eventPresentation(event).primary }}</div>
                    <span v-if="eventPresentation(event).secondary">
                      {{ eventPresentation(event).secondary }}
                    </span>
                  </td>
                  <td>
                    <span
                      class="level-indicator"
                      :class="`level-indicator--${event.level || 'info'}`"
                    >
                      <v-icon size="14">{{ levelIcon(event.level) }}</v-icon>
                      {{ event.level }}
                    </span>
                  </td>
                  <td class="open-cell">
                    <v-icon size="19">mdi-chevron-right</v-icon>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div v-else class="mobile-event-list">
            <button
              v-for="event in currentEvents"
              :key="event.rowKey"
              type="button"
              class="mobile-event"
              :class="`mobile-event--${event.level || 'info'}`"
              @click="selectedEvent = event"
            >
              <span class="mobile-event__topline">
                <span
                  class="participant-token"
                  :class="participantTone(event.participantLabel)"
                >
                  <span class="participant-token__anchor" aria-hidden="true">
                    {{ participantNumber(event.participantLabel) }}
                  </span>
                  <span class="participant-token__label">
                    {{ event.participantLabel }}
                  </span>
                </span>
                <span>{{ formatDateTime(event.occurredAt) }}</span>
              </span>
              <strong>{{ eventPresentation(event).primary }}</strong>
              <span
                v-if="eventPresentation(event).secondary"
                class="mobile-event__subtitle"
              >
                {{ eventPresentation(event).secondary }}
              </span>
              <span class="mobile-event__meta">
                <span
                  class="level-indicator"
                  :class="`level-indicator--${event.level || 'info'}`"
                >
                  <v-icon size="14">{{ levelIcon(event.level) }}</v-icon>
                  {{ event.level }}
                </span>
              </span>
            </button>
          </div>
        </template>

        <div v-else-if="!loading && !errorMessage" class="empty-logs">
          <div class="empty-logs__icon">
            <v-icon size="34">mdi-text-box-search-outline</v-icon>
          </div>
          <h3>{{ $t('LogExplorer.noActivityFound') }}</h3>
          <p>{{ $t('LogExplorer.noEventsMatch') }}</p>
        </div>

        <div class="pagination-bar">
          <v-select
            v-model="pageSize"
            :items="[10, 20, 50]"
            :label="$t('LogExplorer.rows')"
            density="compact"
            variant="outlined"
            hide-details
            class="rows-select"
          />
          <span>{{ visibleRange }}</span>
          <div class="pagination-actions">
            <v-btn
              icon="mdi-chevron-left"
              variant="text"
              size="small"
              :aria-label="$t('LogExplorer.previousPage')"
              :disabled="loading || pageIndex === 0"
              @click="previousPage"
            />
            <v-btn
              icon="mdi-chevron-right"
              variant="text"
              size="small"
              :aria-label="$t('LogExplorer.nextPage')"
              :disabled="loading || !currentPage?.hasNextPage"
              @click="nextPage"
            />
          </div>
        </div>
      </section>
    </div>

    <v-navigation-drawer
      :model-value="Boolean(selectedEvent)"
      location="right"
      temporary
      :width="smAndDown ? '100%' : 460"
      class="event-drawer"
      @update:model-value="(value) => !value && (selectedEvent = null)"
    >
      <template v-if="selectedEvent">
        <div class="drawer-heading">
          <div class="drawer-heading__icon">
            <v-icon size="22">{{ levelIcon(selectedEvent.level) }}</v-icon>
          </div>
          <div class="drawer-heading__copy">
            <div class="surface-kicker">
              {{ $t('LogExplorer.eventDetails') }}
            </div>
            <h2>{{ eventPresentation(selectedEvent).primary }}</h2>
            <p v-if="eventPresentation(selectedEvent).secondary">
              {{ eventPresentation(selectedEvent).secondary }}
            </p>
          </div>
          <v-btn
            icon="mdi-close"
            variant="text"
            size="small"
            :aria-label="$t('LogExplorer.closeDetails')"
            @click="selectedEvent = null"
          />
        </div>

        <div
          v-if="['warning', 'error'].includes(selectedEvent.level)"
          class="drawer-badges"
        >
          <span
            class="level-badge"
            :class="`level-badge--${selectedEvent.level || 'info'}`"
            >{{ formatIdentifier(selectedEvent.level) }}</span
          >
        </div>

        <dl class="event-summary">
          <div>
            <dt>{{ $t('LogExplorer.participant') }}</dt>
            <dd>
              <span
                class="participant-token"
                :class="participantTone(selectedEvent.participantLabel)"
              >
                <span class="participant-token__anchor" aria-hidden="true">
                  {{ participantNumber(selectedEvent.participantLabel) }}
                </span>
                <span class="participant-token__label">
                  {{ selectedEvent.participantLabel }}
                </span>
              </span>
            </dd>
          </div>
          <div>
            <dt>
              {{
                isClientReportedEvent(selectedEvent)
                  ? $t('LogExplorer.browserTime')
                  : $t('LogExplorer.occurred')
              }}
            </dt>
            <dd>{{ formatDateTime(selectedEvent.occurredAt) }}</dd>
          </div>
        </dl>

        <p
          v-if="selectedEvent.eventType === 'TASK_STARTED'"
          class="event-time-note"
        >
          {{ $t('LogExplorer.taskStartedNote') }}
        </p>
        <p
          v-else-if="isClientReportedEvent(selectedEvent)"
          class="event-time-note"
        >
          {{ $t('LogExplorer.clientTimeNote') }}
        </p>

        <section
          v-if="selectedEvent.eventType === 'STRUCTURED_RESPONSE_ACTIVITY'"
          class="drawer-details"
          aria-labelledby="structured-activity-heading"
        >
          <h3 id="structured-activity-heading">
            {{
              STAGE_LABELS[selectedEvent.details?.scopeRef]
                ? $t('LogExplorer.selectedAnswers')
                : $t('LogExplorer.questionnaireActivity')
            }}
          </h3>
          <p>
            {{ $t('LogExplorer.structuredCountsNote') }}
          </p>
          <dl class="detail-grid">
            <template
              v-for="item in structuredActivityItems(selectedEvent)"
              :key="item.itemRef"
            >
              <dt>{{ item.label }}</dt>
              <dd>
                {{
                  $t(
                    'LogExplorer.updatesInRecord',
                    { count: item.changes },
                    item.changes,
                  )
                }}
              </dd>
            </template>
          </dl>
        </section>

        <section
          v-if="detailEntries.length"
          class="drawer-details"
          aria-labelledby="event-specific-heading"
        >
          <h3 id="event-specific-heading">
            {{ $t('LogExplorer.eventDetails') }}
          </h3>
          <p v-if="selectedEvent.eventType === 'ANSWER_EDITED'">
            {{ $t('LogExplorer.answerEditedNote') }}
          </p>
          <p
            v-else-if="selectedEvent.eventType === 'QUESTION_RESPONSE_UPDATED'"
          >
            {{ $t('LogExplorer.questionResponseNote') }}
          </p>
          <p v-if="detailEntries.some(([key]) => key === 'taskDurationMs')">
            {{ $t('LogExplorer.taskDurationNote') }}
          </p>
          <dl class="detail-grid">
            <template v-for="[key, value] in detailEntries" :key="key">
              <dt>{{ detailLabel(key) }}</dt>
              <dd>{{ formatDetailValue(key, value) }}</dd>
            </template>
          </dl>
        </section>

        <details v-if="selectedEvent.receivedAt" class="delivery-diagnostics">
          <summary>{{ $t('LogExplorer.serverReceipt') }}</summary>
          <dl class="detail-grid">
            <dt>{{ $t('LogExplorer.receivedByServer') }}</dt>
            <dd>{{ formatDateTime(selectedEvent.receivedAt) }}</dd>
          </dl>
        </details>
      </template>
    </v-navigation-drawer>
  </v-container>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useStore } from 'vuex'
import { useDisplay } from 'vuetify'
import { db } from '@/app/plugins/firebase'
import {
  getParticipantEvents,
  getParticipantLabels,
  getStudyLogCount,
  getStudyLogPage,
  localDateRange,
} from '@/shared/services/studyLogQuery'
import ParticipantTimeline from '@/shared/components/logs/ParticipantTimeline.vue'
import StudyLogOverview from '@/shared/components/logs/StudyLogOverview.vue'
import LogExportDialog from '@/shared/components/logs/LogExportDialog.vue'
import { buildParticipantTimeline } from '@/shared/utils/participantTimeline'

const props = defineProps({ id: { type: String, required: true } })
const store = useStore()
const { smAndDown, xs } = useDisplay()
const timezone =
  Intl.DateTimeFormat().resolvedOptions().timeZone || 'local time'
const formatIdentifier = (value = '') =>
  (typeof value === 'string' ? value : '')
    .toLowerCase()
    .split(/[_-]/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
const TASK_TYPE_LABELS = Object.freeze({
  'no-answer': 'No Answer',
  'post-test': 'Short Answer',
  'text-area': 'Paragraph Answer',
  'post-form': 'Google Forms Link',
  sus: 'SUS',
  'nasa-tlx': 'NASA-TLX',
  sart: 'Situational Awareness Rating Technique (SART)',
  'tam-1': 'TAM-1',
  'tam-2': 'TAM-2',
  'tam-3': 'TAM-3',
})
const MEDIA_TYPE_LABELS = Object.freeze({
  audio: 'Audio recording',
  webcam: 'Webcam recording',
  screen: 'Screen recording',
})
const formatTaskType = (value) => TASK_TYPE_LABELS[value] || null
const mediaTypeShortLabel = (value) =>
  ({ audio: 'Audio', webcam: 'Webcam', screen: 'Screen' })[value] || value
const parseTaskRef = (value) => {
  const match = /^task:(0|[1-9]\d*)$/.exec(value || '')
  if (!match) return null
  const index = Number(match[1])
  return Number.isSafeInteger(index) ? index : null
}
const parseFieldRef = (value) => {
  const match = /^(preTest|postTest|task):(\d+):(answer|comment)$/.exec(
    value || '',
  )
  if (!match) return null
  const index = Number(match[2])
  return Number.isSafeInteger(index)
    ? { section: match[1], index, field: match[3] }
    : null
}
const parseHeuristicFieldRef = (value) => {
  const match = /^heuristic:(\d+):question:(\d+):(answer|comment)$/.exec(
    value || '',
  )
  if (!match) return null
  const heuristicIndex = Number(match[1])
  const questionIndex = Number(match[2])
  return Number.isSafeInteger(heuristicIndex) &&
    Number.isSafeInteger(questionIndex)
    ? { heuristicIndex, questionIndex, field: match[3] }
    : null
}
const filterOptions = (values) =>
  values.map((value) => ({ title: formatIdentifier(value), value }))
const participantSequence = (label = '') => /\d+/.exec(label)?.[0]
const participantNumber = (label) => {
  const sequence = participantSequence(label)
  return sequence ? String(Number(sequence)).padStart(2, '0') : '--'
}
const participantTone = (label) => {
  const sequence = participantSequence(label)
  const seed = sequence
    ? Number(sequence)
    : [...String(label)].reduce(
        (total, character) => total + character.charCodeAt(0),
        0,
      )
  return `participant-token--tone-${seed % 6}`
}
const EVENT_TYPES_BY_STUDY = Object.freeze({
  HEURISTIC: [
    'STUDY_VIEW_OPENED',
    'QUESTION_RESPONSE_UPDATED',
    'STUDY_SUBMITTED',
  ],
  USER: [
    'STUDY_VIEW_OPENED',
    'ANSWER_EDITED',
    'CONSENT_ACCEPTED',
    'TASK_ATTEMPT_FINISHED',
    'TASK_STARTED',
    'MEDIA_RECORDING_OUTCOME',
    'BROWSER_SIGNAL_CAPTURE_ATTACHED',
    'STRUCTURED_RESPONSE_ACTIVITY',
    'STUDY_SUBMITTED',
  ],
  CARD_SORTING: [
    'STUDY_VIEW_OPENED',
    'CONSENT_ACCEPTED',
    'ANSWER_EDITED',
    'STRUCTURED_RESPONSE_ACTIVITY',
    'CARD_SORT_STARTED',
    'CARD_SORT_FINISHED',
    'STUDY_SUBMITTED',
  ],
  FOCUS_GROUP: ['SESSION_STARTED', 'SESSION_ENDED'],
})
const levels = ['info', 'warning', 'error']
const sources = filterOptions(['study-client', 'logging-service'])
const emptyFilters = () => ({
  participantLabel: null,
  eventType: null,
  level: null,
  source: null,
  startDate: '',
  endDate: '',
})
const draft = reactive(emptyFilters())
const appliedFilters = ref({})
const participantLabels = ref([])
const pages = ref([])
const pageIndex = ref(0)
const pageSize = ref(20)
const totalCount = ref(null)
const countCache = new Map()
const loading = ref(false)
const errorMessage = ref('')
const updatedAt = ref(null)
const selectedEvent = ref(null)
const filtersExpanded = ref(true)
let participantTimer

const study = computed(() => store.getters.test || {})
const eventTypes = computed(() =>
  filterOptions(EVENT_TYPES_BY_STUDY[study.value.testType] || []),
)
const studyTitle = computed(
  () => study.value.testTitle || study.value.title || 'Study activity',
)
const studyTypeLabel = computed(() => {
  if (study.value.testType === 'HEURISTIC') return 'Heuristic evaluation'
  if (study.value.testType === 'CARD_SORTING') return 'Card sorting'
  if (study.value.testType === 'FOCUS_GROUP') return 'Focus group'
  if (study.value.subType === 'USER_MODERATED') return 'Moderated user test'
  if (study.value.testType === 'USER') return 'Unmoderated user test'
  return 'Research study'
})
const STUDY_TYPE_ICONS = Object.freeze({
  HEURISTIC: 'mdi-clipboard-search-outline',
  CARD_SORTING: 'mdi-cards-outline',
  FOCUS_GROUP: 'mdi-account-group-outline',
})
const studyTypeIcon = computed(
  () => STUDY_TYPE_ICONS[study.value.testType] || 'mdi-account-check-outline',
)
const hasDraftFilters = computed(() => Object.values(draft).some(Boolean))
const activeFilterCount = computed(
  () =>
    Object.keys(appliedFilters.value).filter((key) => key !== 'endBefore')
      .length,
)
const currentPage = computed(() => pages.value[pageIndex.value] || null)
const currentEvents = computed(() => currentPage.value?.events || [])
const visibleRange = computed(() => {
  if (!currentEvents.value.length)
    return totalCount.value === 0 ? '0 of 0' : '0 shown'
  const start = (currentPage.value.number - 1) * pageSize.value + 1
  const end = start + currentEvents.value.length - 1
  return totalCount.value === null
    ? `${start}–${end} shown`
    : `${start}–${end} of ${totalCount.value.toLocaleString()}`
})
const structuredDimensionLabels = Object.freeze({
  mentalDemand: 'Mental demand',
  physicalDemand: 'Physical demand',
  temporalDemand: 'Temporal demand',
  performance: 'Performance',
  effort: 'Effort',
  frustration: 'Frustration',
  instability: 'Instability',
  complexity: 'Complexity',
  variability: 'Variability',
  arousal: 'Arousal',
  concentration: 'Concentration',
  division: 'Division',
  spareCapacity: 'Spare capacity',
  informationQuantity: 'Information quantity',
  informationQuality: 'Information quality',
  familiarity: 'Familiarity',
})
const structuredItemLabel = (itemRef) => {
  const susMatch = /^sus:question:(\d+)$/.exec(itemRef || '')
  if (susMatch) return `SUS · Question ${Number(susMatch[1]) + 1}`

  const instrumentMatch = /^(nasa-tlx|sart):([^:]+)$/.exec(itemRef || '')
  if (instrumentMatch) {
    const [, instrument, dimension] = instrumentMatch
    return `${formatTaskType(instrument)} · ${structuredDimensionLabels[dimension] || formatIdentifier(dimension)}`
  }

  const tamMatch = /^(tam-[123]):([^:]+):(\d+)$/.exec(itemRef || '')
  if (tamMatch) {
    const [, instrument, construct, index] = tamMatch
    return `${TASK_TYPE_LABELS[instrument]} · ${formatIdentifier(construct)} item ${Number(index) + 1}`
  }

  const stageMatch = /^(preTest|postTest):question:(\d+)$/.exec(itemRef || '')
  if (stageMatch) {
    return `${stageMatch[1] === 'preTest' ? 'Pre-test' : 'Post-test'} · Question ${Number(stageMatch[2]) + 1}`
  }

  return 'Structured response item'
}
const structuredInstrumentOrder = Object.freeze([
  'sus',
  'nasa-tlx',
  'sart',
  'tam-1',
  'tam-2',
  'tam-3',
])
const structuredDimensionOrder = Object.freeze({
  'nasa-tlx': [
    'mentalDemand',
    'physicalDemand',
    'temporalDemand',
    'performance',
    'effort',
    'frustration',
  ],
  sart: [
    'instability',
    'complexity',
    'variability',
    'arousal',
    'concentration',
    'division',
    'spareCapacity',
    'informationQuantity',
    'informationQuality',
    'familiarity',
  ],
  'tam-1': ['perceivedUsefulness', 'perceivedEaseOfUse'],
  'tam-2': [
    'intentionToUse',
    'perceivedUsefulness',
    'perceivedEaseOfUse',
    'subjectiveNorm',
    'voluntariness',
    'image',
    'jobRelevance',
    'outputQuality',
    'resultDemonstrability',
  ],
  'tam-3': [
    'perceivedUsefulness',
    'perceivedEaseOfUse',
    'subjectiveNorm',
    'image',
    'jobRelevance',
    'outputQuality',
    'resultDemonstrability',
    'computerSelfEfficacy',
    'perceptionsOfExternalControl',
    'computerAnxiety',
    'computerPlayfulness',
    'perceivedEnjoyment',
    'objectiveUsability',
    'behavioralIntention',
    'usePatterns',
    'experience',
    'voluntariness',
  ],
})
const structuredItemSortKey = (itemRef) => {
  const susMatch = /^sus:question:(\d+)$/.exec(itemRef || '')
  if (susMatch) return [0, 0, Number(susMatch[1])]

  const instrumentMatch = /^(nasa-tlx|sart):([^:]+)$/.exec(itemRef || '')
  if (instrumentMatch) {
    const [, instrument, dimension] = instrumentMatch
    const instrumentIndex = structuredInstrumentOrder.indexOf(instrument)
    const dimensionIndex =
      structuredDimensionOrder[instrument]?.indexOf(dimension) ?? -1
    return [
      1,
      instrumentIndex === -1
        ? structuredInstrumentOrder.length
        : instrumentIndex,
      dimensionIndex === -1 ? Number.MAX_SAFE_INTEGER : dimensionIndex,
    ]
  }

  const tamMatch = /^(tam-[123]):([^:]+):(\d+)$/.exec(itemRef || '')
  if (tamMatch) {
    const [, instrument, construct, index] = tamMatch
    const instrumentIndex = structuredInstrumentOrder.indexOf(instrument)
    const constructIndex =
      structuredDimensionOrder[instrument]?.indexOf(construct) ?? -1
    return [
      1,
      instrumentIndex === -1
        ? structuredInstrumentOrder.length
        : instrumentIndex,
      constructIndex === -1 ? Number.MAX_SAFE_INTEGER : constructIndex,
      Number(index),
    ]
  }

  const stageMatch = /^(preTest|postTest):question:(\d+)$/.exec(itemRef || '')
  if (stageMatch) {
    return [2, stageMatch[1] === 'preTest' ? 0 : 1, Number(stageMatch[2])]
  }

  return [3, 0, itemRef || '']
}
const compareStructuredItemRefs = (left, right) => {
  const leftKey = structuredItemSortKey(left)
  const rightKey = structuredItemSortKey(right)
  const length = Math.max(leftKey.length, rightKey.length)
  for (let index = 0; index < length; index += 1) {
    if (leftKey[index] === rightKey[index]) continue
    if (leftKey[index] === undefined) return -1
    if (rightKey[index] === undefined) return 1
    return leftKey[index] < rightKey[index] ? -1 : 1
  }
  return left.localeCompare(right)
}
const structuredActivityItems = (event) =>
  (Array.isArray(event?.details?.items) ? event.details.items : [])
    .filter((item) => typeof item?.itemRef === 'string')
    .map((item) => ({
      itemRef: item.itemRef,
      changes: Number.isFinite(Number(item.changes)) ? Number(item.changes) : 0,
      label: structuredItemLabel(item.itemRef),
    }))
    .sort((left, right) =>
      compareStructuredItemRefs(left.itemRef, right.itemRef),
    )
const STAGE_LABELS = Object.freeze({
  preTest: 'Pre-test',
  postTest: 'Post-test',
})
const structuredStageQuestions = (event) =>
  structuredActivityItems(event)
    .map((item) => /^(?:preTest|postTest):question:(\d+)$/.exec(item.itemRef))
    .filter(Boolean)
    .map((match) => Number(match[1]) + 1)
const structuredActivityCount = (event) =>
  structuredActivityItems(event).reduce(
    (total, item) => total + item.changes,
    0,
  )
const eventPresentation = (event) => {
  const details = event?.details || {}
  const taskIndex = parseTaskRef(details.taskRef)
  const taskName = (index) => `Task ${index + 1}`
  const instrument = formatTaskType(details.taskType)
  const field = parseFieldRef(details.fieldRef)
  const heuristicField = parseHeuristicFieldRef(details.fieldRef)
  let primary
  let secondary

  if (event?.eventType === 'STUDY_VIEW_OPENED') primary = 'Study opened'
  else if (event?.eventType === 'CONSENT_ACCEPTED') primary = 'Consent accepted'
  else if (event?.eventType === 'STUDY_SUBMITTED') primary = 'Study submitted'
  else if (event?.eventType === 'CARD_SORT_STARTED')
    primary = 'Card sorting started'
  else if (event?.eventType === 'CARD_SORT_FINISHED')
    primary = 'Card sorting finished'
  else if (event?.eventType === 'SESSION_STARTED') primary = 'Session started'
  else if (event?.eventType === 'SESSION_ENDED') primary = 'Session ended'
  else if (event?.eventType === 'ANSWER_EDITED' && field) {
    const action =
      field.section === 'task' && field.field === 'comment'
        ? 'Observation edited'
        : 'Answer edited'
    if (field.section === 'preTest' || field.section === 'postTest') {
      primary = `${field.section === 'preTest' ? 'Pre-test' : 'Post-test'} · Answer edited`
      secondary = `Question ${field.index + 1}`
    } else if (field.section === 'task') {
      primary = `${taskName(field.index)} · ${action}`
      const fieldLabel =
        field.field === 'comment' ? 'Observations' : 'Answer field'
      secondary = [instrument, fieldLabel].filter(Boolean).join(' · ')
    }
  } else if (event?.eventType === 'ANSWER_EDITED' && heuristicField) {
    primary =
      typeof event.message === 'string' && event.message.trim()
        ? event.message.trim()
        : 'Answer field edited'
    secondary = `Heuristic ${heuristicField.heuristicIndex + 1} · Question ${heuristicField.questionIndex + 1} · ${formatIdentifier(heuristicField.field)} field`
  } else if (event?.eventType === 'TASK_STARTED' && taskIndex !== null) {
    primary = `${taskName(taskIndex)} · Started`
    secondary = instrument
  } else if (
    event?.eventType === 'TASK_ATTEMPT_FINISHED' &&
    taskIndex !== null
  ) {
    const outcome =
      details.outcome === 'completed'
        ? 'Completed'
        : details.outcome === 'not_completed'
          ? 'Could not finish'
          : null
    if (outcome) {
      primary = `${taskName(taskIndex)} · ${outcome}`
      secondary = instrument
    }
  } else if (
    event?.eventType === 'MEDIA_RECORDING_OUTCOME' &&
    taskIndex !== null
  ) {
    const outcome = {
      completed: 'Recording saved',
      failed: 'Recording failed',
      permission_denied: 'Permission not granted',
      cancelled: 'Screen sharing cancelled',
    }[details.outcome]
    const mediaType = MEDIA_TYPE_LABELS[details.mediaType]
    if (outcome && mediaType) {
      primary = `${taskName(taskIndex)} · ${outcome}`
      secondary = mediaType
    }
  } else if (event?.eventType === 'STRUCTURED_RESPONSE_ACTIVITY') {
    const count = structuredActivityCount(event)
    const updates = `${count} ${count === 1 ? 'update' : 'updates'}`
    const scope = /^task:(\d+)$/.exec(details.scopeRef || '')
    const stage = STAGE_LABELS[details.scopeRef]
    if (stage) {
      const questions = structuredStageQuestions(event)
      primary = `${stage} · ${questions.length > 1 ? 'Answers selected' : 'Answer selected'}`
      secondary = questions.length
        ? `${questions.length > 1 ? 'Questions' : 'Question'} ${questions.join(', ')}`
        : updates
    } else if (scope) {
      primary = `${taskName(Number(scope[1]))} · Questionnaire activity`
      secondary = [instrument, updates].filter(Boolean).join(' · ')
    } else {
      primary = 'Structured response activity'
      secondary = updates
    }
  } else if (event?.eventType === 'QUESTION_RESPONSE_UPDATED') {
    primary = 'Question response updated'
    const match = /^heuristic:(\d+):question:(\d+)$/.exec(
      details.questionRef || '',
    )
    if (match) {
      const heuristicIndex = Number(match[1])
      const questionIndex = Number(match[2])
      if (
        Number.isSafeInteger(heuristicIndex) &&
        Number.isSafeInteger(questionIndex)
      ) {
        secondary = `Heuristic ${heuristicIndex + 1} · Question ${questionIndex + 1}`
      }
    }
  }

  if (!primary) {
    const message =
      typeof event?.message === 'string' ? event.message.trim() : ''
    primary = message || formatIdentifier(event?.eventType) || 'Unknown event'
    if (event?.eventType === 'TASK_ATTEMPT_FINISHED' && taskIndex !== null) {
      secondary = taskName(taskIndex)
    }
  }

  const typeLabel = formatIdentifier(event?.eventType)
  if (
    secondary &&
    [primary, typeLabel].some(
      (value) =>
        value && secondary.toLocaleLowerCase() === value.toLocaleLowerCase(),
    )
  ) {
    secondary = null
  }
  return { primary, secondary: secondary || null }
}
const eventAriaLabel = (event) => {
  const { primary, secondary } = eventPresentation(event)
  return [
    `View details for ${primary}`,
    secondary,
    `participant ${event.participantLabel}`,
    formatDateTime(event.occurredAt),
    `${formatIdentifier(event.level || 'info')} level`,
  ]
    .filter(Boolean)
    .join(', ')
}
const detailEntries = computed(() => {
  const event = selectedEvent.value
  const details = event?.details || {}
  const hasPositiveValue = (value) =>
    Number.isFinite(Number(value)) && Number(value) > 0
  const hasLength = (value) =>
    Number.isFinite(Number(value)) && Number(value) >= 0
  if (event?.eventType === 'STRUCTURED_RESPONSE_ACTIVITY') return []
  if (event?.eventType === 'ANSWER_EDITED') {
    const field = parseFieldRef(details.fieldRef)
    const entries = []
    if (field && ['preTest', 'postTest'].includes(field.section)) {
      entries.push(['fieldKind', field.field])
    }
    if (
      hasLength(details.initialLength) &&
      hasLength(details.resultingLength)
    ) {
      entries.push([
        'characterLengths',
        [Number(details.initialLength), Number(details.resultingLength)],
      ])
    }
    if (hasPositiveValue(details.editOperations)) {
      entries.push(['editOperations', Number(details.editOperations)])
    }
    if (hasPositiveValue(details.editSpanMs)) {
      entries.push(['editSpanMs', Number(details.editSpanMs)])
    }
    if (hasPositiveValue(details.pasteOperations)) {
      entries.push(['pasteOperations', Number(details.pasteOperations)])
    }
    return entries
  }
  if (event?.eventType === 'TASK_ATTEMPT_FINISHED') {
    const entries = []
    if (hasPositiveValue(details.taskDurationMs)) {
      entries.push(['taskDurationMs', Number(details.taskDurationMs)])
    }
    const recordingTypes = Array.isArray(details.recordingTypes)
      ? details.recordingTypes.filter((type) => MEDIA_TYPE_LABELS[type])
      : []
    if (recordingTypes.length) entries.push(['recordingTypes', recordingTypes])
    return entries
  }
  if (event?.eventType === 'MEDIA_RECORDING_OUTCOME') {
    const entries = []
    if (['permission', 'capture', 'upload'].includes(details.stage)) {
      entries.push(['stage', details.stage])
    }
    if (
      [
        'unsupported',
        'cancelled',
        'wrongSurface',
        'error',
        'permissionDenied',
        'deviceUnavailable',
        'captureError',
        'emptyRecording',
        'uploadError',
      ].includes(details.reason)
    ) {
      entries.push(['reason', details.reason])
    }
    return entries
  }
  if (event?.eventType === 'QUESTION_RESPONSE_UPDATED') {
    const entries = []
    const changedFields = Array.isArray(details.changedFields)
      ? details.changedFields.filter((field) =>
          ['frequency', 'severity', 'answer', 'comment'].includes(field),
        )
      : []
    if (changedFields.length) entries.push(['changedFields', changedFields])
    if (hasPositiveValue(details.interactionSpanMs)) {
      entries.push(['interactionSpanMs', Number(details.interactionSpanMs)])
    }
    for (const key of [
      'frequencyChanges',
      'severityChanges',
      'answerChanges',
      'commentInputChanges',
    ]) {
      if (hasPositiveValue(details[key]))
        entries.push([key, Number(details[key])])
    }
    return entries
  }
  return []
})

const filterKey = () =>
  JSON.stringify(appliedFilters.value, (_key, value) =>
    value instanceof Date ? value.toISOString() : value,
  )

const queryError = (error) =>
  error?.code === 'failed-precondition'
    ? 'This filter combination is unavailable because its Firestore index is not deployed.'
    : 'Activity logs could not be loaded. Check your access and try again.'

const replaceFirstPage = async ({
  recount = false,
  forceCount = false,
} = {}) => {
  loading.value = true
  errorMessage.value = ''
  const countKey = filterKey()
  try {
    const pagePromise = getStudyLogPage({
      db,
      studyId: props.id,
      filters: appliedFilters.value,
      pageSize: pageSize.value,
    })
    const shouldCount = recount && (forceCount || !countCache.has(countKey))
    const countPromise = shouldCount
      ? getStudyLogCount({
          db,
          studyId: props.id,
          filters: appliedFilters.value,
        })
      : Promise.resolve(countCache.get(countKey) ?? totalCount.value)
    const [pageResult, countResult] = await Promise.allSettled([
      pagePromise,
      countPromise,
    ])
    if (pageResult.status === 'rejected') throw pageResult.reason
    pages.value = [{ ...pageResult.value, number: 1 }]
    pageIndex.value = 0
    if (countResult.status === 'fulfilled' && countResult.value !== undefined) {
      totalCount.value = countResult.value
      countCache.set(countKey, countResult.value)
    } else {
      totalCount.value = null
      if (shouldCount) countCache.delete(countKey)
    }
    updatedAt.value = new Date()
  } catch (error) {
    errorMessage.value = queryError(error)
  } finally {
    loading.value = false
  }
}

const applyFilters = async () => {
  try {
    appliedFilters.value = {
      ...Object.fromEntries(
        ['participantLabel', 'eventType', 'level', 'source'].flatMap((key) =>
          draft[key] ? [[key, draft[key]]] : [],
        ),
      ),
      ...localDateRange(draft.startDate, draft.endDate),
    }
  } catch {
    errorMessage.value = 'The end date must not be before the start date.'
    return
  }
  await replaceFirstPage({ recount: true })
}

const clearFilters = async () => {
  Object.assign(draft, emptyFilters())
  appliedFilters.value = {}
  await replaceFirstPage({ recount: true })
}
const refresh = () => replaceFirstPage({ recount: true, forceCount: true })

const nextPage = async () => {
  if (pages.value[pageIndex.value + 1]) {
    pageIndex.value++
    return
  }
  if (!currentPage.value?.hasNextPage) return
  loading.value = true
  errorMessage.value = ''
  try {
    const next = await getStudyLogPage({
      db,
      studyId: props.id,
      filters: appliedFilters.value,
      pageSize: pageSize.value,
      after: currentPage.value.lastCursor,
    })
    pages.value.push({ ...next, number: currentPage.value.number + 1 })
    if (pages.value.length > 10) pages.value.shift()
    else pageIndex.value++
  } catch (error) {
    errorMessage.value = queryError(error)
  } finally {
    loading.value = false
  }
}

const previousPage = () => {
  if (pageIndex.value > 0) pageIndex.value--
}
const searchParticipants = (prefix) => {
  clearTimeout(participantTimer)
  participantTimer = setTimeout(async () => {
    try {
      participantLabels.value = await getParticipantLabels({
        db,
        studyId: props.id,
        prefix: prefix || '',
      })
    } catch {
      participantLabels.value = []
    }
  }, 250)
}
// Picking a participant makes the autocomplete search for that label, which
// would shrink the list to that one participant.
const searchFilterParticipants = (text) =>
  searchParticipants(text === draft.participantLabel ? '' : text)
const searchTimelineParticipants = (text) =>
  searchParticipants(text === timelineParticipant.value ? '' : text)

const toDate = (value) => value?.toDate?.() || (value ? new Date(value) : null)
const formatDateTime = (value) => {
  const date = toDate(value)
  return date
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'medium',
      }).format(date)
    : 'Unavailable'
}
const formatDate = (value) => {
  const date = toDate(value)
  return date
    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
    : 'Unavailable'
}
const formatClock = (value) => {
  const date = toDate(value)
  return date
    ? new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' }).format(date)
    : ''
}
const formatTime = (value) =>
  new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(value)
const levelIcon = (level) =>
  ({
    warning: 'mdi-alert-outline',
    error: 'mdi-alert-circle-outline',
    info: 'mdi-information-outline',
  })[level] || 'mdi-information-outline'
const formatDuration = (milliseconds) => {
  const value = Number(milliseconds)
  if (!Number.isFinite(value)) return 'Unavailable'
  if (value < 1000) return `${value.toLocaleString()} ms`
  return `${(value / 1000).toLocaleString(undefined, {
    maximumFractionDigits: 1,
  })} s`
}
const isClientReportedEvent = (event) =>
  event?.timeQuality === 'client-unverified' || event?.source === 'study-client'
const DETAIL_LABELS = Object.freeze({
  fieldKind: 'Field',
  characterLengths: 'Text length',
  recordingTypes: 'Requested recordings',
  stage: 'Recording stage',
  reason: 'Reason',
  taskDurationMs: 'Timed task activity',
  changedFields: 'Changed',
  interactionSpanMs: 'Interaction span',
  frequencyChanges: 'Frequency changes',
  severityChanges: 'Severity changes',
  answerChanges: 'Option changes',
  commentInputChanges: 'Comment input changes',
  editSpanMs: 'Active edit span',
  editOperations: 'Input activity',
  pasteOperations: 'Paste actions',
})
const detailLabel = (key) =>
  DETAIL_LABELS[key] ||
  key.replace(/([A-Z])/g, ' $1').replace(/^./, (value) => value.toUpperCase())
const pluralized = (value, unit) =>
  `${Number(value).toLocaleString()} ${unit}${Number(value) === 1 ? '' : 's'}`
const formatDetailValue = (key, value) => {
  if (key === 'fieldKind')
    return value === 'comment' ? 'Comment field' : 'Answer field'
  if (key === 'characterLengths') {
    if (!Array.isArray(value) || value.length !== 2) return 'Unavailable'
    return `${value[0].toLocaleString()} → ${value[1].toLocaleString()} characters`
  }
  if (key === 'recordingTypes')
    return value.map((type) => MEDIA_TYPE_LABELS[type]).join(', ')
  if (key === 'stage') return formatIdentifier(value)
  if (key === 'reason')
    return (
      {
        unsupported: 'Screen capture is unsupported',
        cancelled: 'Screen sharing was cancelled',
        wrongSurface: 'Requested screen surface was not selected',
        error: 'Screen capture could not start',
        permissionDenied: 'Permission was not granted',
        deviceUnavailable: 'Recording device unavailable',
        captureError: 'Media capture failed',
        emptyRecording: 'No media was captured',
        uploadError: 'Media upload failed',
      }[value] || formatIdentifier(value)
    )
  if (key === 'taskDurationMs') return formatDuration(value)
  if (key === 'changedFields') {
    return value
      .filter((field) =>
        ['frequency', 'severity', 'answer', 'comment'].includes(field),
      )
      .map(formatIdentifier)
      .join(', ')
  }
  if (key === 'editSpanMs' || key === 'interactionSpanMs') {
    return formatDuration(value)
  }
  if (['frequencyChanges', 'severityChanges', 'answerChanges'].includes(key)) {
    return pluralized(value, 'change')
  }
  if (key === 'commentInputChanges') return pluralized(value, 'input event')
  if (key === 'editOperations') return pluralized(value, 'input event')
  if (key === 'pasteOperations') return pluralized(value, 'paste event')
  return formatIdentifier(value)
}

watch(pageSize, () => replaceFirstPage())

// Participant timeline: one participant's full history, grouped by step.
// The flat list stays the default until the timeline is reviewed.
const viewMode = ref('events')
const timelineParticipant = ref(null)
const timelineEvents = ref([])
const timelineLoading = ref(false)
const timelineError = ref('')
const timeline = computed(() =>
  timelineEvents.value.length
    ? buildParticipantTimeline(timelineEvents.value)
    : null,
)
const loadTimeline = async () => {
  const participantLabel = timelineParticipant.value
  if (!participantLabel) {
    timelineEvents.value = []
    return
  }
  timelineLoading.value = true
  timelineError.value = ''
  try {
    const events = await getParticipantEvents({
      db,
      studyId: props.id,
      participantLabel,
    })
    if (timelineParticipant.value === participantLabel) {
      timelineEvents.value = events
    }
  } catch (error) {
    timelineError.value = queryError(error)
  } finally {
    timelineLoading.value = false
  }
}
watch(timelineParticipant, loadTimeline)

// Overview cards open the event list with their filter applied.
const showFilteredEvents = async (filters) => {
  Object.assign(draft, emptyFilters(), filters)
  viewMode.value = 'events'
  await applyFilters()
}
watch(participantLabels, (labels) => {
  if (!timelineParticipant.value && labels.length) {
    timelineParticipant.value = labels[0]
  }
})
onMounted(async () => {
  if (xs?.value) filtersExpanded.value = false
  searchParticipants('')
  await replaceFirstPage({ recount: true })
})
onBeforeUnmount(() => clearTimeout(participantTimer))
</script>

<style scoped>
@media (max-width: 600px) {
  .view-switch :deep(.v-btn-toggle) {
    display: grid;
    width: 100%;
    height: auto;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .view-switch :deep(.v-btn) {
    height: auto !important;
    min-height: 48px;
    padding: 6px 4px;
    font-size: 0.7rem;
  }
  .view-switch :deep(.v-btn__content) {
    white-space: normal;
  }
}
.logs-page {
  --logs-navy: #00213f;
  --logs-coral: #ff425a;
  --logs-surface: #ffffff;
  --logs-soft: #f5f7fb;
  --logs-border: #d7dce7;
  --logs-muted: #657187;
  min-height: 100%;
  padding: 20px clamp(16px, 2.5vw, 40px) 40px;
  color: #172033;
}
.logs-shell {
  width: 100%;
  max-width: 1560px;
  margin: 0 auto;
}
.study-context {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 16px;
  align-items: center;
  min-height: 132px;
  padding: 20px 24px;
  border-radius: 8px;
  background: linear-gradient(112deg, #00213f 0%, #40263c 56%, #ff425a 140%);
  color: #ffffff;
  box-shadow: 0 10px 26px rgba(0, 33, 63, 0.14);
}
.study-context__icon,
.drawer-heading__icon {
  display: grid;
  width: 48px;
  height: 48px;
  place-items: center;
  border: 1px solid rgba(255, 255, 255, 0.24);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.14);
}
.study-context__copy {
  min-width: 0;
}
.study-context__eyebrow,
.surface-kicker {
  margin-bottom: 4px;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0;
  text-transform: uppercase;
}
.study-context__eyebrow {
  color: rgba(255, 255, 255, 0.72);
}
.study-context h1 {
  overflow-wrap: anywhere;
  margin: 0;
  font-size: clamp(1.55rem, 2vw, 2rem);
  line-height: 1.18;
}
.study-context p {
  margin: 3px 0 10px;
  color: rgba(255, 255, 255, 0.78);
  font-size: 0.88rem;
}
.study-context__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.context-chip {
  display: inline-flex;
  min-height: 26px;
  align-items: center;
  gap: 6px;
  padding: 3px 9px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
  font-size: 0.78rem;
  font-weight: 600;
}
.study-context__time {
  display: flex;
  max-width: 240px;
  align-items: center;
  gap: 8px;
  color: rgba(255, 255, 255, 0.78);
  font-size: 0.8rem;
  text-align: right;
}
.delivery-notice {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 38px;
  margin: 12px 0;
  padding: 8px 12px;
  border-left: 3px solid var(--logs-coral);
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.66);
  color: #4b5568;
  font-size: 0.84rem;
}
.delivery-notice .v-icon {
  color: var(--logs-navy);
}
.filter-surface,
.events-surface {
  border: 1px solid var(--logs-border);
  border-radius: 8px;
  background: var(--logs-surface);
}
.filter-surface {
  margin-bottom: 12px;
  padding: 14px 18px 16px;
}
.surface-heading,
.events-toolbar,
.events-title-row,
.refresh-area,
.pagination-bar,
.pagination-actions {
  display: flex;
  align-items: center;
}
.surface-heading,
.events-toolbar {
  justify-content: space-between;
}
.surface-kicker {
  color: var(--logs-muted);
}
.surface-heading h2,
.events-toolbar h2,
.drawer-heading h2 {
  margin: 0;
  color: var(--logs-navy);
  font-size: 1.02rem;
  line-height: 1.3;
}
.filter-count,
.range-label {
  color: var(--logs-muted);
  font-size: 0.78rem;
  font-weight: 600;
}
.filter-count {
  padding: 4px 9px;
  border-radius: 999px;
  background: rgba(255, 66, 90, 0.1);
  color: #b41f37;
}
.mobile-filter-toggle {
  display: none;
}
.filter-layout {
  display: grid;
  gap: 10px;
  margin-top: 8px;
}
.filter-group {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
.filter-group legend {
  margin-bottom: 5px;
  color: var(--logs-muted);
  font-size: 0.69rem;
  font-weight: 700;
  text-transform: uppercase;
}
.primary-filter-grid,
.date-filter-grid,
.filter-lower-row {
  display: grid;
  gap: 10px;
}
.primary-filter-grid {
  grid-template-columns: repeat(4, minmax(150px, 1fr));
}
.filter-lower-row {
  grid-template-columns: minmax(360px, 1fr) auto;
  align-items: end;
}
.date-filter-grid {
  grid-template-columns: repeat(2, minmax(170px, 240px));
}
.filter-layout :deep(.v-field) {
  border-radius: 6px;
  background: var(--logs-soft);
}
.filter-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
}
.filter-actions .v-btn {
  min-height: 40px;
}
.logs-error {
  margin-bottom: 14px;
  border-radius: 6px;
}
.events-surface {
  overflow: hidden;
}
.events-toolbar {
  min-height: 60px;
  padding: 11px 18px;
}
.events-title-row {
  gap: 10px;
}
.refresh-area {
  gap: 12px;
}
.updated-at {
  color: var(--logs-muted);
  font-size: 0.78rem;
}
.table-scroll {
  overflow-x: auto;
  border-top: 1px solid var(--logs-border);
}
.log-table {
  width: 100%;
  min-width: 780px;
  table-layout: fixed;
  border-collapse: collapse;
}
.occurrence-column {
  width: 126px;
}
.participant-column {
  width: 150px;
}
.level-column {
  width: 96px;
}
.open-column {
  width: 44px;
}
.log-table th {
  padding: 9px 14px;
  background: var(--logs-soft);
  color: var(--logs-muted);
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0;
  text-align: left;
  text-transform: uppercase;
}
.log-table td {
  padding: 10px 14px;
  border-top: 1px solid #e8ebf1;
  color: #344054;
  font-size: 0.84rem;
  vertical-align: middle;
}
.log-row {
  position: relative;
  cursor: pointer;
  transition: background-color 140ms ease;
}
.log-row td:first-child {
  border-left: 3px solid #65809a;
}
.log-row--warning td:first-child {
  border-left-color: #d97706;
}
.log-row--error td:first-child {
  border-left-color: var(--logs-coral);
}
.log-row:hover,
.log-row:focus-visible {
  outline: 0;
  background: #f8fafc;
  box-shadow: inset 0 0 0 2px rgba(0, 33, 63, 0.32);
}
.occurrence-cell span,
.occurrence-cell strong {
  display: block;
  white-space: nowrap;
}
.occurrence-cell span {
  color: var(--logs-muted);
  font-size: 0.75rem;
}
.occurrence-cell strong {
  color: var(--logs-navy);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
}
.message-cell {
  min-width: 0;
}
.message-cell div {
  color: #172033;
  font-size: 0.84rem;
  font-weight: 650;
  line-height: 1.3;
}
.message-cell span {
  display: block;
  margin-top: 3px;
  color: var(--logs-muted);
  font-size: 0.73rem;
}
.level-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border-radius: 4px;
  font-size: 0.7rem;
  font-weight: 700;
  line-height: 1;
}
.level-badge {
  padding: 5px 7px;
  background: #e8f2fb;
  color: #155b8e;
  text-transform: uppercase;
}
.level-badge--warning {
  background: #fff4dc;
  color: #9a5a00;
}
.level-badge--error {
  background: #ffeaed;
  color: #b41f37;
}
.participant-token {
  --participant-accent: #315d7f;
  --participant-border: #bfd0dd;
  --participant-tint: #eaf2f7;
  display: inline-flex;
  height: 30px;
  align-items: stretch;
  overflow: hidden;
  border: 1px solid var(--participant-border);
  border-radius: 5px;
  background: var(--participant-tint);
  color: #263248;
  line-height: 1;
  white-space: nowrap;
}
.participant-token__anchor,
.participant-token__label {
  display: inline-flex;
  align-items: center;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-variant-numeric: tabular-nums;
}
.participant-token__anchor {
  min-width: 31px;
  justify-content: center;
  background: var(--participant-accent);
  color: #ffffff;
  font-size: 0.68rem;
  font-weight: 800;
}
.participant-token__label {
  padding: 0 9px 0 8px;
  font-size: 0.72rem;
  font-weight: 750;
  letter-spacing: 0.015em;
}
.participant-token--tone-0 {
  --participant-accent: #315d7f;
  --participant-border: #bfd0dd;
  --participant-tint: #eaf2f7;
}
.participant-token--tone-1 {
  --participant-accent: #68516f;
  --participant-border: #d7c8db;
  --participant-tint: #f2edf3;
}
.participant-token--tone-2 {
  --participant-accent: #32665f;
  --participant-border: #bed8d2;
  --participant-tint: #e8f3f0;
}
.participant-token--tone-3 {
  --participant-accent: #76583c;
  --participant-border: #ddcdbb;
  --participant-tint: #f5efe8;
}
.participant-token--tone-4 {
  --participant-accent: #495f78;
  --participant-border: #c7d1dc;
  --participant-tint: #edf1f5;
}
.participant-token--tone-5 {
  --participant-accent: #59643d;
  --participant-border: #d1d7bd;
  --participant-tint: #f0f2e8;
}
.level-indicator {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #536176;
  font-size: 0.7rem;
  font-weight: 700;
  line-height: 1;
  text-transform: uppercase;
}
.level-indicator--warning,
.level-indicator--error {
  padding: 5px 7px;
  border-radius: 4px;
}
.level-indicator--warning {
  background: #fff4dc;
  color: #8b5100;
}
.level-indicator--error {
  background: #ffeaed;
  color: #a91e34;
}
.open-cell {
  width: 40px;
  color: var(--logs-muted) !important;
  text-align: right !important;
}
.open-cell .v-icon {
  border-radius: 50%;
  transition:
    color 140ms ease,
    background-color 140ms ease,
    transform 140ms ease;
}
.log-row:hover .open-cell .v-icon,
.log-row:focus-visible .open-cell .v-icon {
  background: #e7edf3;
  color: var(--logs-navy);
  transform: translateX(2px);
}
.mobile-event-list {
  border-top: 1px solid var(--logs-border);
}
.mobile-event {
  display: flex;
  width: 100%;
  flex-direction: column;
  gap: 7px;
  padding: 16px;
  border: 0;
  border-bottom: 1px solid #e8ebf1;
  border-left: 3px solid #65809a;
  background: #ffffff;
  color: #172033;
  font: inherit;
  text-align: left;
}
.mobile-event--warning {
  border-left-color: #d97706;
}
.mobile-event--error {
  border-left-color: var(--logs-coral);
}
.mobile-event:focus-visible {
  outline: 2px solid var(--logs-navy);
  outline-offset: -2px;
}
.mobile-event__topline,
.mobile-event__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--logs-muted);
  font-size: 0.72rem;
}
.mobile-event__subtitle {
  color: var(--logs-muted);
  font-size: 0.76rem;
}
.empty-logs {
  display: grid;
  min-height: 164px;
  place-items: center;
  align-content: center;
  padding: 24px;
  border-top: 1px solid var(--logs-border);
  text-align: center;
}
.empty-logs__icon {
  display: grid;
  width: 50px;
  height: 50px;
  margin-bottom: 9px;
  place-items: center;
  border-radius: 8px;
  background: #eef1f6;
  color: var(--logs-muted);
}
.empty-logs h3 {
  margin: 0 0 4px;
  color: var(--logs-navy);
  font-size: 1rem;
}
.empty-logs p {
  margin: 0;
  color: var(--logs-muted);
  font-size: 0.84rem;
}
.pagination-bar {
  min-height: 56px;
  justify-content: flex-end;
  gap: 16px;
  padding: 10px 16px;
  border-top: 1px solid var(--logs-border);
  color: var(--logs-muted);
  font-size: 0.78rem;
}
.rows-select {
  max-width: 104px;
  margin-right: auto;
}
.pagination-actions {
  gap: 2px;
}
.event-drawer {
  border-left: 1px solid var(--logs-border);
}
.drawer-heading {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 14px;
  align-items: start;
  padding: 22px 20px 16px;
  background: var(--logs-navy);
  color: #ffffff;
}
.drawer-heading__icon {
  width: 44px;
  height: 44px;
}
.drawer-heading .surface-kicker,
.drawer-heading h2 {
  color: #ffffff;
}
.drawer-heading .drawer-heading__copy > p {
  margin: 5px 0 0;
  color: rgba(255, 255, 255, 0.78);
  font-size: 0.82rem;
  line-height: 1.45;
}
.drawer-heading h2 {
  overflow-wrap: anywhere;
}
.drawer-heading .v-btn {
  color: #ffffff;
}
.drawer-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  padding: 14px 20px;
  border-bottom: 1px solid var(--logs-border);
}
.event-summary {
  margin: 0;
  padding: 6px 20px;
}
.event-time-note {
  margin: 2px 20px 0;
  padding: 11px 12px;
  border-left: 3px solid #65809a;
  background: #f4f7fa;
  color: #4b5568;
  font-size: 0.78rem;
  line-height: 1.5;
}
.event-summary > div {
  display: grid;
  grid-template-columns: 120px minmax(0, 1fr);
  gap: 12px;
  padding: 11px 0;
  border-bottom: 1px solid #e8ebf1;
}
.event-summary dt,
.detail-grid dt {
  color: var(--logs-muted);
  font-size: 0.76rem;
  font-weight: 600;
}
.event-summary dd,
.detail-grid dd {
  overflow-wrap: anywhere;
  margin: 0;
  color: #263248;
  font-size: 0.82rem;
}
.drawer-details {
  padding: 20px;
}
.drawer-details h3 {
  margin: 0 0 14px;
  color: var(--logs-navy);
  font-size: 0.95rem;
}
.drawer-details > p {
  margin: 0 0 18px;
  color: var(--logs-muted);
  font-size: 0.82rem;
  line-height: 1.5;
}
.detail-grid {
  display: grid;
  grid-template-columns: minmax(120px, auto) 1fr;
  gap: 10px 16px;
}
.delivery-diagnostics {
  margin: 0 20px 24px;
  border: 1px solid var(--logs-border);
  border-radius: 6px;
}
.delivery-diagnostics summary {
  padding: 12px 14px;
  color: var(--logs-navy);
  cursor: pointer;
  font-size: 0.84rem;
  font-weight: 650;
}
.delivery-diagnostics[open] summary {
  border-bottom: 1px solid var(--logs-border);
}
.delivery-diagnostics .detail-grid {
  margin: 0;
  padding: 14px;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
@media (min-width: 960px) and (max-width: 1279px) {
  .log-table {
    min-width: 760px;
  }
}
@media (max-width: 959px) {
  .logs-page {
    padding: 16px 14px 32px;
  }
  .study-context {
    grid-template-columns: auto minmax(0, 1fr);
    min-height: auto;
    padding: 20px;
  }
  .study-context__time {
    grid-column: 2;
    max-width: none;
    text-align: left;
  }
  .primary-filter-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .filter-lower-row {
    grid-template-columns: 1fr;
  }
  .date-filter-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 599px) {
  .logs-page {
    padding: 12px 10px 28px;
  }
  .study-context {
    grid-template-columns: 1fr;
    gap: 12px;
    padding: 18px;
  }
  .study-context__icon {
    width: 44px;
    height: 44px;
  }
  .study-context__time {
    grid-column: 1;
  }
  .filter-surface {
    padding: 13px 12px;
  }
  .surface-heading {
    min-height: 38px;
  }
  .surface-heading h2 {
    margin-right: auto;
  }
  .mobile-filter-toggle {
    display: inline-flex;
  }
  .filter-actions,
  .filter-actions .v-btn {
    width: 100%;
  }
  .filter-actions {
    align-items: stretch;
    flex-direction: column;
  }
  .primary-filter-grid,
  .date-filter-grid {
    grid-template-columns: 1fr;
  }
  .events-toolbar {
    align-items: flex-start;
    gap: 12px;
    flex-direction: column;
  }
  .refresh-area {
    width: 100%;
    justify-content: space-between;
  }
  .pagination-bar {
    flex-wrap: wrap;
    gap: 8px;
  }
  .rows-select {
    flex: 0 0 96px;
  }
  .event-summary > div,
  .detail-grid {
    grid-template-columns: 1fr;
    gap: 3px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .log-row,
  .open-cell .v-icon {
    transition: none;
  }
}
</style>
