<template>
  <ShowInfo :title="`${testTitle} - ${$t('UserTestView.PostTestStep.title')}`">
    <template #content>
      <div class="test-content pa-2 pa-sm-4">
        <v-sheet rounded="xl" border class="pa-4 pa-sm-6">
          <div class="d-flex align-center justify-space-between mb-4">
            <v-chip
              color="primary"
              variant="tonal"
              size="small"
              class="font-weight-bold"
            >
              {{
                $t('UserTestView.PostTestStep.question', {
                  number: step + 1,
                })
              }}
            </v-chip>
            <span class="text-caption text-medium-emphasis">{{
              $t('UserTestView.PostTestStep.total', {
                count: postTest.length,
              })
            }}</span>
          </div>

          <v-progress-linear
            :model-value="progressPercentage"
            color="primary"
            height="8"
            rounded
            class="mb-7"
          />

          <div
            v-if="!hasQuestions"
            class="question-shell mx-auto mb-8 text-center"
          >
            <p class="text-body-1 text-medium-emphasis">
              {{ $t('UserTestView.PostTestStep.noQuestions') }}
            </p>
          </div>

          <div
            v-else-if="currentItem"
            class="question-shell mx-auto mb-8"
            @keydown.enter.prevent="handleEnter"
          >
            <h2
              class="text-h4 text-sm-h3 font-weight-bold text-secondary text-center mb-3"
            >
              {{ currentItem.title }}
            </h2>
            <p
              v-if="currentItem.description"
              class="text-subtitle-1 text-center text-medium-emphasis mb-6"
            >
              {{ currentItem.description }}
            </p>

            <div v-if="currentItem.textField" class="answer-field-wrap mx-auto">
              <v-text-field
                v-model="localAnswers[step].answer"
                :data-study-field-ref="`postTest:${step}:answer`"
                :placeholder="$t('UserTestView.PostTestStep.answerPlaceholder')"
                variant="outlined"
                density="comfortable"
                rounded="lg"
                hide-details="auto"
                class="answer-input"
                @update:model-value="updateAnswer(step, $event)"
              />
            </div>
            <div
              v-if="currentItem.selectionField"
              class="answer-field-wrap mx-auto"
            >
              <v-radio-group
                v-model="localAnswers[step].answer"
                hide-details="auto"
                class="options-center"
                @update:model-value="updateAnswer(step, $event)"
              >
                <v-radio
                  v-for="(selection, j) in currentItem.selectionFields"
                  :key="j"
                  :label="selection"
                  :value="selection"
                  density="comfortable"
                  class="mb-1"
                />
              </v-radio-group>
            </div>
            <div v-if="currentItem.type === 'sus'" class="mx-auto">
              <SusForm
                :model-value="localAnswers[step].susAnswers"
                :task-index="step"
                @update:model-value="updateSusAnswers(step, $event)"
              />
            </div>
            <div v-else-if="currentItem.type === 'nasa-tlx'" class="mx-auto">
              <nasaTlxForm
                :nasa-tlx="localAnswers[step].nasaTlxAnswers"
                @update:nasa-tlx="updateNasaTlxAnswers(step, $event)"
              />
            </div>
            <div v-else-if="tamForm" class="mx-auto">
              <component
                :is="tamForm"
                :model-value="localAnswers[step].tamAnswers"
                :task-index="step"
                @update:model-value="updateTamAnswers(step, $event)"
              />
            </div>
            <div
              v-else-if="currentItem.type === 'post-form'"
              class="text-center"
            >
              <p class="text-body-1 text-medium-emphasis mb-4">
                {{ $t('UserTestView.PostTestStep.formHint') }}
              </p>
              <v-btn
                :href="currentItem.postForm"
                target="_blank"
                rel="noopener noreferrer"
                rounded="pill"
                color="primary"
                variant="flat"
                prepend-icon="mdi-open-in-new"
              >
                {{ $t('UserTestView.PostTestStep.openForm') }}
              </v-btn>
            </div>
            <p v-if="isFormIncomplete" class="text-error text-center mt-4">
              {{ $t('UserTestView.TaskStep.validationError') }}
            </p>
          </div>

          <v-row justify="space-between" class="mt-2">
            <v-col cols="auto">
              <v-btn
                v-if="hasQuestions"
                rounded="pill"
                variant="outlined"
                :disabled="step === 0"
                @click="prev"
              >
                {{ $t('UserTestView.PostTestStep.previous') }}
              </v-btn>
            </v-col>
            <v-col cols="auto">
              <v-btn
                v-if="hasQuestions && !isLastStep"
                rounded="pill"
                color="primary"
                variant="flat"
                :disabled="isFormIncomplete"
                @click="next"
              >
                {{ $t('UserTestView.PostTestStep.next') }}
              </v-btn>
              <v-btn
                v-else
                rounded="pill"
                color="primary"
                variant="flat"
                :disabled="isFormIncomplete"
                @click="$emit('done')"
              >
                {{ $t('UserTestView.PostTestStep.done') }}
              </v-btn>
            </v-col>
          </v-row>
        </v-sheet>
      </div>
    </template>
  </ShowInfo>
</template>

<script setup>
import ShowInfo from '@/shared/components/ShowInfo.vue'
import SusForm from '@/ux/UserTest/SusForm.vue'
import nasaTlxForm from '@/ux/UserTest/components/nasaTlxForm.vue'
import TamForm1 from '@/ux/UserTest/components/TamForm1.vue'
import TamForm2 from '@/ux/UserTest/components/TamForm2.vue'
import TamForm3 from '@/ux/UserTest/components/TamForm3.vue'
import { structuredTamSizes } from '@/ux/UserTest/utils/structuredActivity'
import { ref, computed, watch } from 'vue'

const props = defineProps({
  preview: { type: Boolean, default: false },
  testTitle: String,
  postTestTitle: String,
  postTest: Array,
  postTestAnswer: Array,
  postTestCompleted: Boolean,
})

const emit = defineEmits(['done', 'update:postTestAnswer', 'selection-changed'])

const step = ref(0)
const movePreviewQuestion = (direction) => {
  if (!props.preview) return false
  const nextStep = step.value + direction
  if (nextStep < 0 || nextStep >= (props.postTest?.length ?? 0)) return false
  step.value = nextStep
  return true
}

const showLastPreviewQuestion = () => {
  if (props.preview) step.value = Math.max(0, (props.postTest?.length ?? 0) - 1)
}

defineExpose({ movePreviewQuestion, showLastPreviewQuestion })

const SUS_QUESTION_COUNT = 10

// One slot per SUS statement; null until answered (Firestore can't store undefined).
const normalizeSusAnswers = (values) =>
  Array.from({ length: SUS_QUESTION_COUNT }, (_, index) =>
    typeof values?.[index] === 'number' ? values[index] : null,
  )

const TAM_FORMS = { 'tam-1': TamForm1, 'tam-2': TamForm2, 'tam-3': TamForm3 }

const isObject = (value) =>
  !!value && typeof value === 'object' && !Array.isArray(value)

// One slot per TAM statement, sized like the task TAM forms; null until answered.
const normalizeTamAnswers = (type, values) => {
  const source = isObject(values) ? values : {}
  return Object.fromEntries(
    Object.entries(structuredTamSizes[type]).map(([construct, size]) => [
      construct,
      Array.from({ length: size }, (_, index) =>
        typeof source[construct]?.[index] === 'number'
          ? source[construct][index]
          : null,
      ),
    ]),
  )
}

// True when a form variable has no answer object of its own yet.
const isMissingFormAnswers = (question, answer) =>
  (question?.type === 'sus' && !Array.isArray(answer?.susAnswers)) ||
  (question?.type === 'nasa-tlx' && !isObject(answer?.nasaTlxAnswers)) ||
  (!!TAM_FORMS[question?.type] && !isObject(answer?.tamAnswers))

const normalizeAnswers = (questions, answers) => {
  if (!Array.isArray(questions)) return []

  return questions.map((question, index) => {
    const answer = answers?.[index]
    const normalized = {
      ...(answer && typeof answer === 'object' ? answer : {}),
      answer: answer && typeof answer === 'object' ? (answer.answer ?? '') : '',
    }
    if (question?.type === 'sus') {
      normalized.susAnswers = normalizeSusAnswers(normalized.susAnswers)
    }
    if (question?.type === 'nasa-tlx') {
      normalized.nasaTlxAnswers = isObject(normalized.nasaTlxAnswers)
        ? normalized.nasaTlxAnswers
        : {}
    }
    if (TAM_FORMS[question?.type]) {
      normalized.tamAnswers = normalizeTamAnswers(
        question.type,
        normalized.tamAnswers,
      )
    }
    return normalized
  })
}

const localAnswers = ref(normalizeAnswers(props.postTest, props.postTestAnswer))

const hasQuestions = computed(() => (props.postTest?.length ?? 0) > 0)
const currentItem = computed(() => props.postTest?.[step.value] ?? null)
const isLastStep = computed(
  () => !hasQuestions.value || step.value === props.postTest.length - 1,
)
const progressPercentage = computed(() => {
  if (!hasQuestions.value) return 100
  return ((step.value + 1) / props.postTest.length) * 100
})
const tamForm = computed(() => TAM_FORMS[currentItem.value?.type] ?? null)

// SUS and TAM need every statement answered before moving on. NASA-TLX
// sliders always hold a value, and a form link can't be checked from here.
const isFormIncomplete = computed(() => {
  const answer = localAnswers.value[step.value]
  const isNumber = (value) => typeof value === 'number'
  if (currentItem.value?.type === 'sus') {
    return !(answer?.susAnswers ?? []).every(isNumber)
  }
  if (tamForm.value) {
    return !Object.values(answer?.tamAnswers ?? {}).every((values) =>
      values.every(isNumber),
    )
  }
  return false
})

const next = () => {
  if (!hasQuestions.value) return
  if (step.value < props.postTest.length - 1) step.value++
}

const prev = () => {
  if (step.value > 0) step.value--
}

const handleEnter = () => {
  if (isFormIncomplete.value) return
  if (!hasQuestions.value || isLastStep.value) {
    emit('done')
    return
  }
  next()
}

const updateAnswer = (index, value) => {
  if (!localAnswers.value[index]) return
  localAnswers.value[index].answer = value
  emit('update:postTestAnswer', localAnswers.value)
  if (props.postTest?.[index]?.selectionField) {
    emit('selection-changed', {
      itemRef: `postTest:question:${index}`,
      value,
    })
  }
}

const updateSusAnswers = (index, values) => {
  if (!localAnswers.value[index]) return
  localAnswers.value[index].susAnswers = normalizeSusAnswers(values)
  emit('update:postTestAnswer', localAnswers.value)
}

const updateNasaTlxAnswers = (index, values) => {
  if (!localAnswers.value[index]) return
  localAnswers.value[index].nasaTlxAnswers = { ...values }
  emit('update:postTestAnswer', localAnswers.value)
}

const updateTamAnswers = (index, values) => {
  const question = props.postTest?.[index]
  if (!localAnswers.value[index] || !TAM_FORMS[question?.type]) return
  localAnswers.value[index].tamAnswers = normalizeTamAnswers(
    question.type,
    values,
  )
  emit('update:postTestAnswer', localAnswers.value)
}

watch(
  [() => props.postTest, () => props.postTestAnswer],
  ([questions, answers]) => {
    localAnswers.value = normalizeAnswers(questions, answers)
    if (
      Array.isArray(questions) &&
      questions.length > 0 &&
      (!Array.isArray(answers) ||
        answers.length !== questions.length ||
        answers.some((answer) => !answer || typeof answer !== 'object') ||
        questions.some((question, index) =>
          isMissingFormAnswers(question, answers[index]),
        ))
    ) {
      emit('update:postTestAnswer', localAnswers.value)
    }
  },
  { deep: true, immediate: true },
)

watch(
  () => props.postTest?.length,
  (length) => {
    if (length && step.value >= length) {
      step.value = Math.max(0, length - 1)
    }
  },
)
</script>

<style scoped>
.question-shell {
  max-width: 880px;
}

.answer-field-wrap {
  width: 560px;
  max-width: 100%;
}

.answer-input :deep(.v-field__input) {
  font-size: 1.25rem;
  text-align: center;
}

.options-center :deep(.v-selection-control-group) {
  width: fit-content;
  margin-inline: auto;
}
</style>
