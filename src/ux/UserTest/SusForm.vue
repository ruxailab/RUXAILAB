<template>
  <v-form ref="form" v-model="valid">
    <!-- Information header -->
    <v-card variant="elevated" class="mb-6 bg-white sus-card">
      <v-card-text class="text-center">
        <v-icon size="48" color="primary" class="mb-2">
          mdi-clipboard-list-outline
        </v-icon>
        <h3 class="text-h6 font-weight-bold text-primary mb-2">
          {{ $t('UserTestView.SusForm.title') }}
        </h3>
        <i18n-t
          keypath="UserTestView.SusForm.intro"
          tag="p"
          class="text-body-2 text-grey-darken-3 mb-2"
        >
          <template #questions>
            <strong>{{ $t('UserTestView.SusForm.questionCount') }}</strong>
          </template>
          <template #low>
            <strong>{{ $t(susLabels[0]) }}</strong>
          </template>
          <template #high>
            <strong>{{ $t(susLabels[4]) }}</strong>
          </template>
        </i18n-t>
        <p class="text-body-2 text-grey-darken-3">
          {{ $t('UserTestView.SusForm.feedback') }}
        </p>
      </v-card-text>
    </v-card>

    <!-- Progress indicator -->
    <div class="d-flex align-center mb-4">
      <span class="text-subtitle-1">{{
        $t('UserTestView.SusForm.progress', { count: completedCount })
      }}</span>
      <v-progress-linear
        class="ml-4"
        :model-value="(completedCount / 10) * 100"
        :color="completedCount === 10 ? 'success' : 'primary'"
      />
    </div>
    <v-card
      v-for="(question, i) in susQuestions"
      :key="i"
      variant="elevated"
      :class="{
        'my-2': true,
        'border-error': !answers[i],
        'bg-white': true,
        'sus-card': true,
      }"
    >
      <v-card-text>
        <span :class="{ 'text-error': !answers[i] }">{{ $t(question) }} *</span>
        <v-divider class="my-2" />

        <!-- Aquí sí funciona correctamente -->
        <v-radio-group :model-value="answers[i]" inline
          @update:model-value="updateAnswer(i, $event)">
          <v-radio
            v-for="n in 5"
            :key="n"
            :value="n"
            class="d-flex flex-column align-center mx-6"
          >
            <template #label>
              <div class="text-center mt-1">
                {{ $t(susLabels[n - 1]) }}
              </div>
            </template>
          </v-radio>
        </v-radio-group>
      </v-card-text>
    </v-card>
  </v-form>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useStore } from 'vuex'

const props = defineProps({
  taskIndex: {
    type: Number,
    required: true,
  },
  modelValue: {
    type: Array,
    default: () => Array(10).fill(undefined),
  },
})

const emit = defineEmits(['update:modelValue', 'response-changed'])

const store = useStore()
const form = ref(null)
const valid = ref(false)

// Contador de respuestas completadas
const completedCount = computed(() => {
  return answers.value.filter((answer) => typeof answer === 'number').length
})

// Respuestas locales reactivas usando v-model
const answers = computed({
  get: () => props.modelValue,
  set: (newValue) => {
    emit('update:modelValue', newValue)
  },
})

const susLabels = [
  'stronglyDisagree',
  'disagree',
  'neutral',
  'agree',
  'stronglyAgree',
].map((label) => `UserTestView.SusForm.labels.${label}`)

const susQuestions = Array.from(
  { length: 10 },
  (_, i) => `UserTestView.SusForm.questions.q${i + 1}`,
)

const updateAnswer = (index, value) => {
  const nextAnswers = [...answers.value]
  nextAnswers[index] = value
  emit('update:modelValue', nextAnswers)
  emit('response-changed', {
    itemRef: 'sus:question:' + index,
    value,
  })
}
</script>

<style scoped>
.sus-card {
  background: #fff !important;
  border: 1px solid rgba(0, 0, 0, 0.08) !important;
}

.sus-card :deep(.v-card-text) {
  background: #fff !important;
}

.sus-card :deep(.v-radio-group) {
  background: #fff !important;
}

.sus-card :deep(.v-field) {
  background: #fff !important;
}
</style>
