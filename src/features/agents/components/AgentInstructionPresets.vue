<template>
  <div class="mb-4">
    <v-select
      v-model="selectedPresetId"
      :items="presets"
      item-title="title"
      item-value="id"
      :label="t('agents.presets.label')"
      :hint="t('agents.presets.hint')"
      :disabled="disabled"
      persistent-hint
      clearable
    />
    <v-card v-if="selectedPreset" variant="tonal" class="mt-3">
      <v-card-text>
        <p class="text-subtitle-2 mb-2">{{ t('agents.presets.preview') }}</p>
        <p class="preset-preview">{{ presetInstructions }}</p>
        <p class="text-body-2 mt-3">{{ t('agents.presets.simulationHint') }}</p>
        <p v-if="hasInstructions" class="text-body-2 mt-3">
          {{ t('agents.presets.existingInstructions') }}
        </p>
      </v-card-text>
      <v-card-actions class="flex-wrap ga-2 px-4 pb-4">
        <v-btn :disabled="disabled" @click="selectedPresetId = null">
          {{ t('agents.actions.cancel') }}
        </v-btn>
        <template v-if="hasInstructions">
          <v-btn :disabled="disabled" @click="applyPreset('replace')">
            {{ t('agents.presets.replace') }}
          </v-btn>
          <v-btn
            color="primary"
            :disabled="disabled"
            @click="applyPreset('append')"
          >
            {{ t('agents.presets.append') }}
          </v-btn>
        </template>
        <v-btn
          v-else
          color="primary"
          :disabled="disabled"
          @click="applyPreset('replace')"
        >
          {{ t('agents.presets.apply') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps({
  modelValue: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue'])
const { t } = useI18n()
const selectedPresetId = ref(null)
const presets = computed(() => [
  {
    id: 'firstTime',
    title: t('agents.presets.firstTime.title'),
    instructions: t('agents.presets.firstTime.instructions'),
  },
  {
    id: 'experienced',
    title: t('agents.presets.experienced.title'),
    instructions: t('agents.presets.experienced.instructions'),
  },
  {
    id: 'limitedTechnicalExperience',
    title: t('agents.presets.limitedTechnicalExperience.title'),
    instructions: t('agents.presets.limitedTechnicalExperience.instructions'),
  },
  {
    id: 'accessibility',
    title: t('agents.presets.accessibility.title'),
    instructions: t('agents.presets.accessibility.instructions'),
  },
])
const selectedPreset = computed(() =>
  presets.value.find((preset) => preset.id === selectedPresetId.value),
)
const presetInstructions = computed(() =>
  selectedPreset.value
    ? `${selectedPreset.value.instructions}\n\n${t('agents.presets.guidance')}`
    : '',
)
const hasInstructions = computed(() => Boolean(props.modelValue.trim()))

const applyPreset = (mode) => {
  if (props.disabled || !selectedPreset.value) return
  const instructions =
    mode === 'append' && hasInstructions.value
      ? `${props.modelValue}\n\n${presetInstructions.value}`
      : presetInstructions.value
  emit('update:modelValue', instructions)
  selectedPresetId.value = null
}
</script>

<style scoped>
.preset-preview {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
