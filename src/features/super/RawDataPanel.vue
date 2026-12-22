<template>
  <div v-if="loading" class="raw-loading">
    <v-progress-circular indeterminate color="primary" />
  </div>
  <v-alert v-else-if="error" type="error" variant="tonal">
    {{ error }}
  </v-alert>
  <div v-else class="raw-data-wrapper">
    <div class="raw-data-actions">
      <v-btn
        color="primary"
        variant="text"
        prepend-icon="mdi-content-copy"
        @click="copyData"
      >
        {{ t('superAdminDashboard.rawDataCopy') }}
      </v-btn>
    </div>
    <pre class="raw-data-content">{{ json }}</pre>
  </div>
</template>

<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import { doc, getDocFromServer } from 'firebase/firestore'
import { useI18n } from 'vue-i18n'
import { db } from '@/app/plugins/firebase'
import { showError, showSuccess } from '@/shared/utils/toast'

const props = defineProps({ path: { type: String, required: true } })
const { t } = useI18n()
const loading = ref(false)
const error = ref('')
const json = ref('')
let requestId = 0

async function copyData() {
  try {
    await navigator.clipboard.writeText(json.value)
    showSuccess('superAdminDashboard.rawDataCopied')
  } catch {
    showError('superAdminDashboard.rawDataCopyError')
  }
}

watch(
  () => props.path,
  async (path) => {
    const request = ++requestId
    loading.value = true
    error.value = ''
    json.value = ''
    try {
      const segments = path.split('/')
      if (segments.length !== 2 || segments.some((segment) => !segment)) {
        throw new Error(t('superAdminDashboard.rawDataMissingId'))
      }
      const snapshot = await getDocFromServer(doc(db, ...segments))
      if (!snapshot.exists())
        throw new Error(t('superAdminDashboard.rawDataNotFound'))
      if (request === requestId)
        json.value = JSON.stringify(snapshot.data(), null, 2)
    } catch (err) {
      if (request === requestId) {
        error.value = `${t('superAdminDashboard.rawDataError')} ${err?.message || String(err)}`
      }
    } finally {
      if (request === requestId) loading.value = false
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  requestId += 1
})
</script>

<style scoped>
.raw-loading {
  display: grid;
  min-height: 150px;
  place-items: center;
}

.raw-data-actions {
  display: flex;
  justify-content: flex-end;
}

.raw-data-content {
  max-height: 60vh;
  overflow: auto;
  padding: 16px;
  border-radius: 8px;
  background: #f5f7fb;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
