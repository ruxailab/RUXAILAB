<template>
  <div
    class="task-completion-editor d-inline-flex align-center ga-1"
    data-testid="task-completion-editor"
    @click.stop
  >
    <v-menu v-if="editable" location="bottom" :disabled="saving">
      <template #activator="{ props: menuProps }">
        <v-chip
          v-bind="menuProps"
          :size="size"
          :variant="variant"
          :color="statusColor"
          :prepend-icon="statusIcon"
          class="task-completion-chip"
          :disabled="saving"
          :title="$t('analytics.completionOverride.editHint')"
          data-testid="task-completion-edit"
        >
          {{ statusLabel }}
          <v-icon size="14" end>mdi-menu-down</v-icon>
        </v-chip>
      </template>
      <v-list density="compact">
        <v-list-item
          :active="completed"
          data-testid="task-completion-mark-completed"
          @click="emitChange(true)"
        >
          <v-list-item-title>
            {{ $t('analytics.completionOverride.markCompleted') }}
          </v-list-item-title>
        </v-list-item>
        <v-list-item
          :active="!completed"
          data-testid="task-completion-mark-incomplete"
          @click="emitChange(false)"
        >
          <v-list-item-title>
            {{ $t('analytics.completionOverride.markCouldNotFinish') }}
          </v-list-item-title>
        </v-list-item>
      </v-list>
    </v-menu>

    <v-chip
      v-else
      :size="size"
      :variant="variant"
      :color="statusColor"
      :prepend-icon="statusIcon"
      class="task-completion-chip"
    >
      {{ statusLabel }}
    </v-chip>

    <v-tooltip v-if="overridden" location="top">
      <template #activator="{ props: tooltipProps }">
        <v-chip
          v-bind="tooltipProps"
          size="x-small"
          color="warning"
          variant="tonal"
          prepend-icon="mdi-pencil-outline"
          data-testid="task-completion-overridden"
        >
          {{ $t('analytics.completionOverride.changed') }}
        </v-chip>
      </template>
      <span>{{ overrideTooltip }}</span>
    </v-tooltip>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps({
  completed: { type: Boolean, default: false },
  attempted: { type: Boolean, default: false },
  overridden: { type: Boolean, default: false },
  participantCompleted: { default: undefined },
  statusLabel: { type: String, default: '' },
  statusColor: { type: String, default: 'grey' },
  editable: { type: Boolean, default: false },
  saving: { type: Boolean, default: false },
  size: { type: String, default: 'small' },
  variant: { type: String, default: 'tonal' },
})

const emit = defineEmits(['change'])
const { t } = useI18n()

const statusIcon = computed(() => {
  if (props.completed) return 'mdi-check-circle'
  if (props.attempted) return 'mdi-progress-close'
  return 'mdi-minus-circle-outline'
})

const overrideTooltip = computed(() => {
  const original =
    props.participantCompleted === true
      ? t('analytics.completed')
      : t('analytics.couldNotFinish')
  return t('analytics.completionOverride.participantMarked', {
    status: original,
  })
})

const emitChange = (nextCompleted) => {
  if (props.saving) return
  if (props.attempted && props.completed === nextCompleted) return
  emit('change', nextCompleted)
}
</script>
