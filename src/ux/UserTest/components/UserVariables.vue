<template>
  <v-row justify="center">
    <v-col lg="12" class="px-0 py-5">
      <v-card class="elevation-2 rounded-lg pa-md-6" width="100%">
        <v-row class="pa-4">
          <v-col>
            <v-card-title
              class="text-h5 font-weight-bold mb-0 pa-0"
              :style="{ color: $vuetify.theme.current.colors['on-surface'] }"
            >
              {{
                type === 'pre-test'
                  ? $t('ModeratedTest.preTestVariables')
                  : $t('ModeratedTest.postTestVariables')
              }}
            </v-card-title>
            <p class="text-body-1" style="color: #4b5563">
              {{ $t('ModeratedTest.configureVariables', { type: type }) }}
            </p>
          </v-col>
        </v-row>
        <v-card-text>
          <v-expansion-panels
            v-if="items.length > 0"
            variant="accordion"
            class="elevation-0"
            style="border: 1px solid #e5e7eb; border-radius: 12px"
          >
            <v-expansion-panel
              v-for="(item, i) in items"
              :key="i"
              class="rounded-lg mb-2"
              :disabled="isSaving"
            >
              <v-expansion-panel-title class="py-3 px-4">
                <div class="d-flex align-center">
                  <span
                    class="text-body-1 font-weight-medium"
                    :class="{ 'text-error': !item.title || !item.title.trim() }"
                  >
                    {{
                      item.title ||
                      $t('UserTestTable.fallbacks.untitledVariable')
                    }}
                  </span>
                  <v-icon
                    v-if="!item.title || !item.title.trim()"
                    color="error"
                    size="small"
                    class="ml-2"
                  >
                    mdi-alert-circle
                  </v-icon>
                  <v-chip
                    v-if="isFormType(item)"
                    size="small"
                    color="primary"
                    variant="tonal"
                    class="ml-2"
                  >
                    {{ typeLabel(item.type) }}
                  </v-chip>
                </div>
              </v-expansion-panel-title>
              <v-expansion-panel-text class="pa-md-4">
                <v-form @submit.prevent>
                  <v-text-field
                    v-model="item.title"
                    :label="$t('UserTestTable.inputs.variableName')"
                    variant="outlined"
                    density="comfortable"
                    :rules="[(v) => !!v || $t('errors.fieldRequired')]"
                    color="primary"
                    class="mb-md-4"
                    :disabled="isTemplate"
                    @update:model-value="markDirty"
                  />
                  <v-textarea
                    v-model="item.description"
                    :label="$t('UserTestTable.inputs.description')"
                    variant="outlined"
                    density="comfortable"
                    color="primary"
                    rows="3"
                    class="mb-4"
                    :disabled="isTemplate"
                    @update:model-value="markDirty"
                  />
                  <v-alert
                    v-if="typeMessage(item.type)"
                    type="info"
                    variant="tonal"
                    density="compact"
                    class="mb-2"
                    :text="typeMessage(item.type)"
                  />
                  <v-text-field
                    v-if="item.type === 'post-form'"
                    v-model="item.postForm"
                    :label="$t('CreateTask.selectItems.googleFormsLink')"
                    :placeholder="
                      $t('CreateTask.configuration.postFormPlaceholder')
                    "
                    prepend-inner-icon="mdi-form-select"
                    variant="outlined"
                    density="comfortable"
                    color="primary"
                    class="mt-2"
                    :rules="urlRules"
                    :disabled="isTemplate"
                    @update:model-value="markDirty"
                  />
                  <div v-if="item.selectionField">
                    <div
                      v-for="(field, index) in item.selectionFields"
                      :key="index"
                      class="d-flex align-center mb-2"
                    >
                      <v-text-field
                        v-model="item.selectionFields[index]"
                        :label="
                          $t('UserTestTable.inputs.selection') + ` ${index + 1}`
                        "
                        variant="outlined"
                        density="comfortable"
                        :rules="[(v) => !!v || $t('errors.fieldRequired')]"
                        color="primary"
                        class="mr-md-2 flex-grow-1"
                        :disabled="isTemplate"
                        @update:model-value="markDirty"
                      />
                      <v-icon
                        v-if="!isTemplate"
                        color="accent"
                        class="mr-2"
                        @click="newSelection(i)"
                      >
                        mdi-plus-circle
                      </v-icon>
                      <v-icon
                        v-if="!isTemplate && item.selectionFields.length > 2"
                        color="error"
                        @click="showDeleteOption(i, index)"
                      >
                        mdi-trash-can-outline
                      </v-icon>
                    </div>
                    <div
                      v-if="item.selectionFields.length === 0"
                      class="text-body-2 mb-4"
                    >
                      <span>{{ $t('UserTestTable.messages.noOptions') }}</span>
                      <v-btn
                        variant="text"
                        color="accent"
                        class="text-capitalize"
                        :disabled="isTemplate"
                        @click="newSelection(i)"
                      >
                        <v-icon start> mdi-plus </v-icon>
                        {{ $t('UserTestTable.buttons.addFirstOption') }}
                      </v-btn>
                    </div>
                  </div>
                  <v-row align="center" class="mt-2">
                    <v-col v-if="!isFormType(item)" cols="12" sm="5">
                      <v-checkbox
                        v-model="item.selectionField"
                        :label="$t('UserTestTable.checkboxes.selectionField')"
                        color="primary"
                        :disabled="isTemplate"
                        @update:model-value="(selectField(i), markDirty())"
                      />
                    </v-col>
                    <v-col v-if="!isFormType(item)" cols="12" sm="5">
                      <v-checkbox
                        v-model="item.textField"
                        :label="$t('UserTestTable.checkboxes.textField')"
                        color="primary"
                        :disabled="isTemplate"
                        @update:model-value="(selectText(i), markDirty())"
                      />
                    </v-col>
                    <v-spacer v-if="isFormType(item)" />
                    <v-col cols="12" sm="auto" class="text-right">
                      <v-btn
                        icon
                        color="error"
                        :disabled="isTemplate"
                        @click="showDeleteVariable(i)"
                      >
                        <v-icon>mdi-trash-can-outline</v-icon>
                      </v-btn>
                    </v-col>
                  </v-row>
                </v-form>
              </v-expansion-panel-text>
            </v-expansion-panel>
          </v-expansion-panels>
          <v-alert
            v-else
            type="info"
            icon="mdi-information-outline"
            class="mt-4 rounded-lg"
            :text="$t('UserTestTable.messages.noVariables')"
          />
        </v-card-text>
        <v-card-actions>
          <v-card
            class="border-dashed text-center py-6"
            width="100%"
            variant="outlined"
            style="
              cursor: pointer;
              border-style: dashed !important;
              border-color: #d1d5db;
            "
            :class="{ 'disabled-card': isTemplate }"
            @click="showModal"
          >
            <v-card-text>
              <v-icon icon="mdi-plus-circle" size="24" class="mb-2" />
              <div class="text-body-1">
                {{ $t('UserTestTable.buttons.createNewVariable') }}
              </div>
            </v-card-text>
          </v-card>
        </v-card-actions>
      </v-card>
    </v-col>
  </v-row>

  <!-- New Variable Dialog -->
  <v-dialog
    v-model="show"
    max-width="600"
    persistent
    transition="dialog-bottom-transition"
  >
    <v-card class="rounded-lg pa-6">
      <v-card-title
        class="text-h6 font-weight-bold mb-4"
        :style="{ color: $vuetify.theme.current.colors['on-surface'] }"
      >
        {{ $t('ModeratedTest.createNewVariableTitle') }}
      </v-card-title>
      <v-card-text>
        <v-form ref="form" v-model="valid">
          <v-text-field
            v-model="newItem"
            :label="$t('UserTestTable.inputs.dialogVariableName')"
            variant="outlined"
            density="comfortable"
            :rules="[(v) => !!v.trim() || $t('errors.fieldRequired')]"
            color="primary"
            :disabled="isTemplate"
            @update:model-value="markDirty"
          />
          <v-select
            v-if="type === 'post-test'"
            v-model="newItemType"
            :items="variableTypes"
            item-title="label"
            item-value="value"
            :label="$t('UserTestTable.inputs.variableType')"
            variant="outlined"
            density="comfortable"
            color="primary"
            :disabled="isTemplate"
          />
          <v-text-field
            v-if="type === 'post-test' && newItemType === 'post-form'"
            v-model="newItemLink"
            :label="$t('CreateTask.selectItems.googleFormsLink')"
            :placeholder="$t('CreateTask.configuration.postFormPlaceholder')"
            prepend-inner-icon="mdi-form-select"
            variant="outlined"
            density="comfortable"
            color="primary"
            :rules="urlRules"
            :disabled="isTemplate"
          />
        </v-form>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn
          color="error"
          variant="outlined"
          class="px-6"
          @click="closeModal"
        >
          <v-icon start> mdi-close </v-icon>
          {{ $t('buttons.close') }}
        </v-btn>
        <v-btn
          color="success"
          variant="flat"
          class="px-6"
          :disabled="!valid || isSaving || isTemplate"
          :loading="isSaving"
          @click="saveNewItem"
        >
          <v-icon start> mdi-content-save </v-icon>
          {{ $t('buttons.save') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <!-- Delete Variable Confirmation Dialog -->
  <v-dialog v-model="showDeleteVariableConfirm" max-width="400" persistent>
    <v-card class="rounded-lg">
      <v-card-title class="text-h6 d-flex align-center">
        <v-icon color="warning" class="mr-2">mdi-alert-circle</v-icon>
        {{ $t('dialogs.deleteVariableConfirm.title') }}
      </v-card-title>
      <v-card-text class="text-body-1">
        {{ $t('dialogs.deleteVariableConfirm.message') }}
      </v-card-text>
      <v-card-actions class="pa-4 pt-0">
        <v-spacer />
        <v-btn variant="text" @click="showDeleteVariableConfirm = false">
          {{ $t('buttons.cancel') }}
        </v-btn>
        <v-btn color="error" variant="flat" @click="confirmDeleteVariable">
          {{ $t('buttons.delete') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <!-- Delete Option Confirmation Dialog -->
  <v-dialog v-model="showDeleteOptionConfirm" max-width="400" persistent>
    <v-card class="rounded-lg">
      <v-card-title class="text-h6 d-flex align-center">
        <v-icon color="warning" class="mr-2">mdi-alert-circle</v-icon>
        {{ $t('dialogs.deleteOptionConfirm.title') }}
      </v-card-title>
      <v-card-text class="text-body-1">
        {{ $t('dialogs.deleteOptionConfirm.message') }}
      </v-card-text>
      <v-card-actions class="pa-4 pt-0">
        <v-spacer />
        <v-btn variant="text" @click="showDeleteOptionConfirm = false">
          {{ $t('buttons.cancel') }}
        </v-btn>
        <v-btn color="error" variant="flat" @click="confirmDeleteOption">
          {{ $t('buttons.delete') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useStore } from 'vuex'
import { useI18n } from 'vue-i18n'

const emit = defineEmits(['update', 'change'])

const props = defineProps({
  type: {
    type: String,
    required: true,
  },
  isTemplate: {
    type: Boolean,
    default: false,
  },
})

const store = useStore()
const { t } = useI18n()

const newItem = ref('')
const newItemType = ref('question')
const newItemLink = ref('')
const items = ref([])
const show = ref(false)
const valid = ref(false)
const form = ref(null)
const isSaving = ref(false)
const isDirty = ref(false)
const showDeleteVariableConfirm = ref(false)
const showDeleteOptionConfirm = ref(false)
const pendingDeleteVariableIndex = ref(null)
const pendingDeleteOptionIndices = ref({
  variableIndex: null,
  optionIndex: null,
})

const test = computed(() => store.getters.test)

// Post-test variables can be a question or one of the forms tasks use.
// The values match the task types, so the same answers and analytics apply.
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

const allItemsValid = computed(() => {
  return items.value.every((item) => item.title && item.title.trim())
})

// to get the correct data source dynamically
const currentVariables = computed(() => {
  if (props.type === 'pre-test') {
    return store.getters['UserStudy/preTest'] || []
  } else {
    return store.getters['UserStudy/postTest'] || []
  }
})

const markDirty = () => {
  if (props.isTemplate) return
  isDirty.value = true
  emit('change')
  emit('update', items.value)
}

const showModal = () => {
  if (props.isTemplate) return
  show.value = true
  newItem.value = ''
  newItemType.value = 'question'
  newItemLink.value = ''
  form.value?.resetValidation()
}

const closeModal = () => {
  show.value = false
  newItem.value = ''
  form.value?.resetValidation()
}

const selectField = (i) => {
  if (props.isTemplate) return
  if (
    items.value[i].selectionField &&
    items.value[i].selectionFields.length === 0
  ) {
    items.value[i].selectionFields.push('', '')
  }
  if (!items.value[i].selectionField) {
    items.value[i].selectionFields = []
  }
  items.value[i].textField = false
  markDirty()
}

const selectText = (i) => {
  if (props.isTemplate) return
  items.value[i].selectionFields = []
  items.value[i].selectionField = false
  markDirty()
}

const showDeleteVariable = (i) => {
  if (props.isTemplate) return
  pendingDeleteVariableIndex.value = i
  showDeleteVariableConfirm.value = true
}

const confirmDeleteVariable = () => {
  if (props.isTemplate) return
  if (pendingDeleteVariableIndex.value !== null) {
    items.value.splice(pendingDeleteVariableIndex.value, 1)
    saveState()
  }
  showDeleteVariableConfirm.value = false
  pendingDeleteVariableIndex.value = null
}

const showDeleteOption = (variableIndex, optionIndex) => {
  if (props.isTemplate) return
  pendingDeleteOptionIndices.value = { variableIndex, optionIndex }
  showDeleteOptionConfirm.value = true
}

const confirmDeleteOption = () => {
  if (props.isTemplate) return
  const { variableIndex, optionIndex } = pendingDeleteOptionIndices.value
  if (variableIndex !== null && optionIndex !== null) {
    items.value[variableIndex].selectionFields.splice(optionIndex, 1)
    markDirty()
  }
  showDeleteOptionConfirm.value = false
  pendingDeleteOptionIndices.value = { variableIndex: null, optionIndex: null }
}

const newSelection = (index) => {
  if (props.isTemplate) return
  items.value[index] = {
    ...items.value[index],
    selectionFields: [...items.value[index].selectionFields, ''],
  }
  markDirty()
}

const saveNewItem = async () => {
  if (props.isTemplate) return
  if (!valid.value) return await form.value?.validate()

  try {
    isSaving.value = true
    const variableType =
      props.type === 'post-test' ? newItemType.value : 'question'
    items.value.push({
      answer: '',
      title: newItem.value.trim(),
      description: '',
      selectionFields: [],
      selectionField: false,
      textField: variableType === 'question',
      ...(props.type === 'post-test' && { type: variableType }),
      ...(variableType === 'post-form' && {
        postForm: newItemLink.value.trim(),
      }),
    })
    newItem.value = ''
    show.value = false
    form.value?.resetValidation()
    saveState()
  } catch (error) {
    console.error('Error adding variable:', error.message)
  } finally {
    isSaving.value = false
  }
}

const saveState = async () => {
  if (props.isTemplate) return
  try {
    const invalidItems = items.value.filter(
      (item) => !item.title || !item.title.trim(),
    )
    if (invalidItems.length > 0) {
      console.error(t('errors.missingVariableTitles'))
      return
    }

    isSaving.value = true
    emit('update', items.value)
    emit('change')
    isDirty.value = false
  } catch (error) {
    console.error('Error saving pre-test:', error.message)
  } finally {
    isSaving.value = false
  }
}

const getVariables = () => {
  items.value = currentVariables.value
    ? JSON.parse(JSON.stringify(currentVariables.value))
    : []
  emit('update', items.value)
}

watch(
  currentVariables,
  (newVal) => {
    // Only update if the data is actually different
    if (JSON.stringify(items.value) !== JSON.stringify(newVal)) {
      items.value = newVal ? JSON.parse(JSON.stringify(newVal)) : []
    }
  },
  { deep: true },
)

onMounted(() => {
  getVariables()
})
</script>

<style scoped>
.v-expansion-panel {
  transition: all 0.3s ease;
}

.v-expansion-panel-title {
  background-color: #ffffff;
}

.v-expansion-panel-text {
  background-color: #f8fafc;
}

.v-btn {
  text-transform: none;
  letter-spacing: 0;
}

.checkbox-container {
  padding: 8px;
}

@media (max-width: 600px) {
  .checkbox-container {
    flex: 0 0 100%;
  }

  .v-row:not(.align-center) {
    flex-direction: column;
  }
}

.disabled-card {
  pointer-events: none;
  opacity: 0.6;
}
</style>
