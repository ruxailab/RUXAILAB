<template>
  <v-data-table
    :headers="headers"
    :items="items"
    :sort-by="tableSortBy"
    :item-value="itemValue"
    density="comfortable"
    class="rounded-lg"
    elevation="2"
    hover
    :loading="loading ?? loadingStudy"
    :items-per-page-text="t('common.table.itemsPerPage')"
    @click:row="emitClick"
    @update:sort-by="updateSortBy"
  >
    <!-- Type Column -->
    <template #item.type="{ item }">
      <v-tooltip location="top">
        <template #activator="{ props }">
          <v-avatar
            v-bind="props"
            size="32"
            :color="getAvatarColor(item)"
            variant="tonal"
          >
            <v-icon size="18">
              {{ getTypeIcon(item) }}
            </v-icon>
          </v-avatar>
        </template>
        <span>
          {{ getTestType(item) }}
        </span>
      </v-tooltip>
    </template>

    <!-- Name Column -->
    <template #item.name="{ item }">
      <div class="d-flex flex-column" style="line-height: 1">
        <div class="text-subtitle-1 font-weight-medium text-on-surface">
          {{ getItemTitle(item) }}
        </div>
      </div>
    </template>

    <template #item.tags="{ item }">
      <v-chip
        v-for="(tag, i) in getTags(item)"
        :key="i"
        :color="tag.color"
        size="small"
        class="ma-1"
      >
        <v-icon start size="14">{{ tag.icon }}</v-icon>
        {{ tag.label }}
      </v-chip>
    </template>

    <template #item.updateDate="{ item }">
      {{ formatItemDate(item) }}
    </template>

    <template #item.creationDate="{ item }">
      {{ formatItemDate(item) }}
    </template>

    <!-- Owner Column -->
    <template #item.owner="{ item }">
      {{ getOwnerName(item) }}
    </template>

    <template #item.evaluator="{ item }">
      {{ item.email }}
    </template>

    <!-- Participants Column -->
    <template #item.participants="{ item }">
      <!-- Sessions: show participant emails -->
      <div v-if="type === 'sessions'" class="d-flex flex-wrap align-center">
        <v-chip
          v-for="(participant, index) in item.participants || []"
          :key="participant.userDocId || participant.email || index"
          size="small"
          variant="tonal"
          color="info"
          class="ma-1"
        >
          {{ participant.email }}
        </v-chip>

        <span
          v-if="!item.participants?.length"
          class="text-medium-emphasis text-body-2"
        >
          -
        </span>
      </div>

      <!-- Other tables: keep participant count -->
      <v-chip
        v-else
        size="small"
        variant="tonal"
        :color="getParticipantCount(item) > 0 ? 'info' : 'light'"
        prepend-icon="mdi-account-multiple"
      >
        {{ getParticipantCount(item) }}
      </v-chip>
    </template>

    <!-- Staff Column -->
    <template #item.staff="{ item }">
      <div class="d-flex flex-wrap align-center">
        <v-chip
          v-for="(staff, index) in item.staff || []"
          :key="staff.userDocId || staff.email || index"
          size="small"
          variant="tonal"
          color="primary"
          class="ma-1"
        >
          {{ staff.email }} - {{ getStaffRoleLabel(staff.role) }}
        </v-chip>

        <span
          v-if="!item.staff?.length"
          class="text-medium-emphasis text-body-2"
        >
          -
        </span>
      </div>
    </template>

    <!-- Session Date Column -->
    <template #item.scheduledAt="{ item }">
      {{ formatDateTime(item.scheduledAt, store.getters['Language/lang']) }}
    </template>

    <!-- Status Column -->
    <template #item.status="{ item }">
      <v-chip
        label
        variant="tonal"
        :color="
          getSessionStatus(item.scheduledAt, item.lifecycleStatus).variant
        "
      >
        {{ getSessionStatus(item.scheduledAt, item.lifecycleStatus).label }}
      </v-chip>
    </template>

    <template v-if="showActions" #item.actions="{ item }">
      <v-btn
        icon
        variant="text"
        size="small"
        color="primary"
        @click.stop="emitPreview(item)"
      >
        <v-icon>mdi-eye</v-icon>
      </v-btn>
    </template>

    <!-- No Data Slot -->
    <template #no-data>
      <div v-if="isFiltered" class="pa-8 text-center text-medium-emphasis">
        <v-icon size="48" color="grey-lighten-1" class="mb-2">
          mdi-magnify-remove-outline
        </v-icon>
        <div class="text-h6 mt-2">{{ t('common.table.noSearchResults') }}</div>
        <div class="text-body-2">
          {{ t('common.table.tryAdjustingSearch') }}
        </div>
      </div>
      <div v-else class="text-center pa-4">
        <span>
          {{ getEmptyStateMessage(t) }}
        </span>
      </div>
    </template>
    <template v-for="(_, name) in $slots" #[name]="slotProps">
      <slot :name="name" v-bind="slotProps" />
    </template>
  </v-data-table>
</template>

<script setup>
import { computed, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useItemFormatting } from '@/shared/composables/useItemFormatting'
import { useItemTypes } from '@/shared/composables/useItemTypes'
import { useDataTableConfig } from '@/shared/composables/useDataTableConfig'
import { formatDateTime } from '@/shared/utils/dateUtils'
import { getSessionStatus } from '@/shared/utils/sessionsUtils'
import store from '@/store'

const props = defineProps({
  items: {
    type: Array,
    required: true,
    default: () => [],
  },
  type: {
    type: String,
    required: true,
  },
  sortBy: {
    type: Array,
    required: false,
    default: null,
  },
  isFiltered: {
    type: Boolean,
    default: false,
  },
  showActions: {
    type: Boolean,
    default: false,
  },
  additionalHeaders: {
    type: Array,
    default: () => [],
  },
  loading: {
    type: Boolean,
    default: null,
  },
})

const emit = defineEmits(['clicked', 'preview-clicked', 'update:sortBy'])

const { t } = useI18n()
const tableSortBy = ref(props.sortBy || [{ key: 'updateDate', order: 'desc' }])
watch(
  () => props.sortBy,
  (value) => {
    tableSortBy.value = value || [{ key: 'updateDate', order: 'desc' }]
  },
)

function updateSortBy(value) {
  tableSortBy.value = value
  emit('update:sortBy', value)
}

// Composables
const typeRef = toRef(props, 'type')
const showActionsRef = toRef(props, 'showActions')
const { headers, getEmptyStateMessage, itemValue } = useDataTableConfig(
  typeRef,
  t,
  {
    showActions: showActionsRef,
    additionalHeaders: toRef(props, 'additionalHeaders'),
  },
)
const {
  getItemTitle,
  getOwnerName,
  getTags,
  getParticipantCount,
  formatItemDate,
  getStaffRoleLabel,
} = useItemFormatting(typeRef)
const { getTypeIcon, getTestType, getAvatarColor } = useItemTypes()

const loadingStudy = computed(() => {
  return store.getters.loading
})

// Event handlers
const emitClick = (event, { item }) => {
  emit('clicked', item)
}

const emitPreview = (item) => {
  emit('preview-clicked', item)
}
</script>

<style scoped>
/* Custom hover effect for rows */
:deep(.v-data-table__tr:hover) {
  background-color: rgba(var(--v-theme-primary), 0.04) !important;
}

/* Ensure proper cursor for clickable rows */
:deep(.v-data-table__tr) {
  cursor: pointer;
}

/* Add margin between rows */
:deep(.v-data-table__tr td) {
  padding-top: 12px !important;
  padding-bottom: 12px !important;
}

/* Header styling */
:deep(.v-data-table-header__content) {
  font-weight: 700 !important;
  color: #1f2937 !important;
}

/* Optional: Add a subtle border between rows for better separation */
:deep(.v-data-table__tr:not(:last-child)) {
  border-bottom: 1px solid rgba(0, 0, 0, 0.05);
}
</style>
