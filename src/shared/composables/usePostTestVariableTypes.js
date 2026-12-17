import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

// Post-test variables can be a question or one of the forms tasks use.
// The values match the task types, so the same answers and analytics apply.
export function usePostTestVariableTypes() {
  const { t } = useI18n()

  const variableTypes = computed(() => [
    { label: t('UserTestTable.variableTypes.question'), value: 'question' },
    { label: t('CreateTask.selectItems.sus'), value: 'sus' },
    { label: t('CreateTask.selectItems.nasaTlx'), value: 'nasa-tlx' },
    { label: t('CreateTask.selectItems.tam1'), value: 'tam-1' },
    { label: t('CreateTask.selectItems.tam2'), value: 'tam-2' },
    { label: t('CreateTask.selectItems.tam3'), value: 'tam-3' },
    { label: t('CreateTask.selectItems.googleFormsLink'), value: 'post-form' },
  ])

  const typeMessages = computed(() => ({
    sus: t('UserTestTable.messages.susVariable'),
    'nasa-tlx': t('UserTestTable.messages.nasaTlxVariable'),
    'tam-1': t('UserTestTable.messages.tamVariable'),
    'tam-2': t('UserTestTable.messages.tamVariable'),
    'tam-3': t('UserTestTable.messages.tamVariable'),
    'post-form': t('UserTestTable.messages.postFormVariable'),
  }))

  // Same rules the task form link uses.
  const urlRules = computed(() => [
    (v) => !!v || t('CreateTask.validation.fieldRequired'),
    (v) => /^https?:\/\/.+/.test(v) || t('CreateTask.validation.validUrl'),
  ])

  // Variables saved before types existed have no type and act as questions.
  const isFormType = (item) => !!item?.type && item.type !== 'question'
  const typeLabel = (type) =>
    variableTypes.value.find((option) => option.value === type)?.label ?? ''
  const typeMessage = (type) => typeMessages.value[type] ?? ''

  // Builds a new variable. Only post-test variables get a type.
  const buildVariable = ({ title, type, link, isPostTest }) => {
    const variableType = isPostTest ? type : 'question'
    return {
      answer: '',
      title: title.trim(),
      description: '',
      selectionFields: [],
      selectionField: false,
      textField: variableType === 'question',
      ...(isPostTest && { type: variableType }),
      ...(variableType === 'post-form' && { postForm: link.trim() }),
    }
  }

  return {
    variableTypes,
    urlRules,
    isFormType,
    typeLabel,
    typeMessage,
    buildVariable,
  }
}
