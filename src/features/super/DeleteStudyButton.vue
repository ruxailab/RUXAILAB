<template>
  <v-tooltip
    v-if="isSuperadmin"
    location="top"
    :text="t('superAdminDashboard.deleteStudy')"
  >
    <template #activator="{ props: tooltipProps }">
      <span v-bind="tooltipProps" class="d-inline-flex">
        <v-btn
          icon="mdi-trash-can-outline"
          size="small"
          variant="text"
          color="error"
          :disabled="disabled"
          :aria-label="$t('superAdminDashboard.deleteStudy')"
          @click.stop="openConfirmation"
        />
      </span>
    </template>
  </v-tooltip>
  <v-dialog v-model="dialog" max-width="520" persistent>
    <v-card>
      <v-card-title>{{ $t('superAdminDashboard.deleteStudy') }}</v-card-title>
      <v-card-text>
        <p>
          {{
            $t('superAdminDashboard.deleteStudyConfirmation', {
              title:
                target?.testTitle || $t('superAdminDashboard.untitledStudy'),
              id: target?.id,
            })
          }}
        </p>
        <p class="mt-3">{{ $t('superAdminDashboard.deleteStudyWarning') }}</p>
        <v-alert v-if="error" type="error" variant="tonal" class="mt-4">
          {{ error }}
        </v-alert>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" :disabled="deleting" @click="dialog = false">
          {{ $t('buttons.cancel') }}
        </v-btn>
        <v-btn
          color="error"
          variant="flat"
          :loading="deleting"
          :disabled="deleting || !isSuperadmin"
          @click="confirmDeletion"
        >
          {{ $t('buttons.delete') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useStore } from 'vuex'
import { useI18n } from 'vue-i18n'

const props = defineProps({
  study: { type: Object, required: true },
  disabled: { type: Boolean, default: false },
})
const emit = defineEmits(['deleted'])
const store = useStore()
const { t } = useI18n()
const isSuperadmin = computed(() => store.getters.user?.accessLevel === 0)
const dialog = ref(false)
const target = ref(null)
const deleting = ref(false)
const error = ref('')

function openConfirmation() {
  target.value = { ...props.study }
  error.value = ''
  dialog.value = true
}

async function confirmDeletion() {
  if (deleting.value) return
  if (!isSuperadmin.value || !target.value?.id) {
    error.value = t('superAdminDashboard.deleteStudyNotAllowed')
    return
  }
  deleting.value = true
  error.value = ''
  try {
    const study = target.value
    await store.dispatch('deleteStudy', study)
    dialog.value = false
    emit('deleted', study.id)
  } catch (err) {
    error.value = `${t('superAdminDashboard.deleteStudyError')} ${err?.message || String(err)}`
  } finally {
    deleting.value = false
  }
}
</script>
