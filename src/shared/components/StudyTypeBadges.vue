<template>
  <div
    v-if="badges.length"
    class="d-flex flex-wrap"
    :class="{ 'ga-1': compact }"
    role="group"
    :aria-label="$t('studyMetadata.groupLabel')"
  >
    <v-chip
      v-for="badge in badges"
      :key="badge.key || badge.label"
      :color="color || badge.color"
      :size="compact ? 'small' : 'large'"
      :class="{ 'ma-1': !compact }"
    >
      <v-icon start :size="compact ? 14 : 20">{{ badge.icon }}</v-icon>
      {{ badge.label }}
    </v-chip>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import {
  getMethodDefinition,
  METHOD_CATEGORIES,
  normalizeStudyType,
} from '@/shared/constants/methodDefinitions'
import { useI18n } from 'vue-i18n'

const props = defineProps({
  test: {
    type: Object,
    required: true,
  },
  color: {
    type: String,
    default: '',
  },
  compact: {
    type: Boolean,
    default: false,
  },
  showTypeAndSubtype: {
    type: Boolean,
    default: false,
  },
})

const { t } = useI18n()
const badges = computed(() => {
  const definition = getMethodDefinition(
    props.test.testType,
    props.test.subType,
  )
  if (props.showTypeAndSubtype) {
    const type = normalizeStudyType(props.test.testType)
    const subtype = String(props.test.subType || '')
      .trim()
      .toUpperCase()
    const typeKeys = {
      USER: 'user',
      HEURISTIC: 'heuristic',
      CARD_SORTING: 'cardSorting',
      MANUAL: 'manualAccessibility',
      AUTOMATIC: 'automaticAccessibility',
      FOCUS_GROUP: 'focusGroup',
    }
    const subtypeKeys = {
      USER_UNMODERATED: 'unmoderated',
      USER_MODERATED: 'moderated',
      QUANTITATIVE: 'quantitative',
      QUALITATIVE: 'qualitative',
    }
    const typeLabel = typeKeys[type]
      ? t(`studyMetadata.types.${typeKeys[type]}`)
      : type || t('studyMetadata.unknownType')
    const tags = [
      {
        key: 'type',
        label: typeLabel,
        color: definition?.color || '#8279b8',
        icon: definition?.icon || 'mdi-flask-outline',
      },
    ]
    if (subtype) {
      tags.push({
        key: 'subtype',
        label: subtypeKeys[subtype]
          ? t(`studyMetadata.subtypes.${subtypeKeys[subtype]}`)
          : subtype,
        color: definition?.color || '#8279b8',
        icon: definition?.icon || 'mdi-tag-outline',
      })
    }
    return tags
  }
  if (!definition) return []

  const category = METHOD_CATEGORIES[definition.category]
  const tags = [
    {
      label: t(`methods.definitions.${definition.id}`),
      color: definition.color,
      icon: definition.icon,
    },
  ]

  if (category) {
    tags.push({
      label: t(`methods.categories.${category.id}`),
      color: category.color,
      icon: category.icon,
    })
  }

  return tags
})
</script>
