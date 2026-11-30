<template>
  <v-card class="option-card">
    <v-card-text>
      <v-row align="center">
        <v-col cols="12" md="auto">
          <div class="option-icon">
            <v-icon
              :color="modelValue ? 'primary' : 'grey-lighten-1'"
              size="32"
            >
              {{ icon }}
            </v-icon>
          </div>
        </v-col>
        <v-col cols="12" md class="py-0 py-md-3">
          <v-row dense>
            <v-col cols="12">
              <h4 class="text-subtitle-1 font-weight-medium">
                {{ title }}
              </h4>
            </v-col>
            <v-col cols="12" class="py-0">
              <p class="text-caption text-grey-darken-1 mb-0">
                {{ description }}
              </p>
              <p
                v-if="warning"
                class="text-caption text-warning mt-1 mb-0 d-flex align-center"
              >
                <v-icon size="14" class="mr-1">mdi-alert-outline</v-icon>
                {{ warning }}
              </p>
            </v-col>
          </v-row>
        </v-col>
        <v-col cols="12" md="auto" class="py-0">
          <v-switch
            :model-value="modelValue"
            color="primary"
            hide-details
            @update:model-value="onToggle"
          />
        </v-col>
      </v-row>
    </v-card-text>
  </v-card>
</template>

<script setup>
defineProps({
  modelValue: {
    type: Boolean,
    required: true,
  },
  icon: {
    type: String,
    required: true,
  },
  title: {
    type: String,
    required: true,
  },
  description: {
    type: String,
    required: true,
  },
  warning: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['update:modelValue', 'change'])

const onToggle = (value) => {
  emit('update:modelValue', value)
  emit('change', value)
}
</script>

<style scoped>
.option-card {
  border: 1px solid rgba(var(--v-theme-outline), 0.2);
  border-radius: 12px;
  transition: all 0.2s ease;
  background: white;
}

.option-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 60px;
  height: 60px;
  background: rgba(var(--v-theme-primary), 0.1);
  border-radius: 12px;
  transition: background-color 0.2s ease;
}

@media (max-width: 768px) {
  .option-icon {
    width: 50px;
    height: 50px;
  }
}
</style>
