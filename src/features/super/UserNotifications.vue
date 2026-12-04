<template>
  <section class="user-notifications">
    <div class="notifications-toolbar">
      <div>
        <p>{{ $t('superAdminDashboard.userTabsDescription.notifications') }}</p>
        <div v-if="!loading && !error" class="notification-counts">
          <v-chip size="small" variant="tonal">
            {{ $t('superAdminDashboard.notificationsUnread', { count: unreadCount }) }}
          </v-chip>
          <v-chip size="small" variant="tonal">
            {{ $t('superAdminDashboard.notificationsRead', { count: notifications.length - unreadCount }) }}
          </v-chip>
        </div>
      </div>
      <v-text-field v-model="search" :label="$t('notificationsPage.searchPlaceholder')"
        prepend-inner-icon="mdi-magnify" variant="outlined" density="comfortable"
        hide-details clearable />
    </div>
    <v-alert v-if="error" type="error" variant="tonal" class="ma-5">
      {{ error }}
    </v-alert>
    <v-data-table v-else :headers="headers" :items="notifications" :search="search"
      :loading="loading" :items-per-page="8"
      :sort-by="[{ key: 'createdTimestamp', order: 'desc' }]" class="user-notifications-table">
      <template #[`item.title`]="{ item }">
        <div class="notification-content">
          <strong>{{ item.title || $t('notificationsPage.notification') }}</strong>
          <p>{{ item.description || $t('notificationsPage.newNotification') }}</p>
        </div>
      </template>
      <template #[`item.type`]="{ item }">
        <v-chip size="small" variant="tonal" :color="getNotificationTypeConfig(item.type).color">
          {{ notificationTypeLabel(item) }}
        </v-chip>
      </template>
      <template #[`item.createdTimestamp`]="{ item }">
        {{ formatDateTime(item.createdDate, locale) }}
      </template>
      <template #[`item.read`]="{ item }">
        <v-chip size="small" variant="tonal" :color="item.read ? 'grey' : 'primary'">
          {{ item.read ? $t('superAdminDashboard.notificationRead') : $t('superAdminDashboard.notificationUnread') }}
        </v-chip>
      </template>
      <template #[`item.readAt`]="{ item }">
        {{ item.read ? formatDateTime(item.readAt, locale) : '—' }}
      </template>
      <template #no-data>{{ $t('notificationsPage.noNotificationsYet') }}</template>
      <template #no-results>{{ $t('notificationsPage.noResultsFound') }}</template>
    </v-data-table>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { collection, getDocsFromServer } from 'firebase/firestore'
import { db } from '@/app/plugins/firebase'
import { getNotificationTypeConfig } from '@/features/notifications/utils/notificationUtils'
import { formatDateTime, toSortableTimestamp } from '@/shared/utils/dateUtils'

const props = defineProps({ userId: { type: String, required: true } })
const { t, locale } = useI18n()
const notifications = ref([])
const loading = ref(false)
const error = ref('')
const search = ref('')
let requestId = 0

const unreadCount = computed(() => notifications.value.filter((notification) => !notification.read).length)
const notificationTypeLabel = (notification) => t(getNotificationTypeConfig(notification.type).label)
const headers = computed(() => [
  {
    title: t('notificationsPage.notification'),
    key: 'title',
    value: (notification) => `${notification.title || ''} ${notification.description || ''}`,
  },
  { title: t('superAdminDashboard.notificationType'), key: 'type', value: notificationTypeLabel },
  { title: t('superAdminDashboard.notificationAuthor'), key: 'author' },
  { title: t('superAdminDashboard.notificationCreated'), key: 'createdTimestamp' },
  { title: t('superAdminDashboard.studyStatusLabel'), key: 'read' },
  { title: t('superAdminDashboard.notificationReadAt'), key: 'readAt', sortable: false },
])

watch(() => props.userId, async (userId) => {
  const request = ++requestId
  notifications.value = []
  search.value = ''
  error.value = ''
  loading.value = true
  try {
    const snapshot = await getDocsFromServer(collection(db, 'users', userId, 'notifications'))
    if (request !== requestId) return
    notifications.value = snapshot.docs.map((document) => {
      const data = document.data()
      return { ...data, id: document.id, createdTimestamp: toSortableTimestamp(data.createdDate) }
    })
  } catch (err) {
    if (request === requestId) {
      error.value = `${t('superAdminDashboard.notificationsError')} ${err?.message || String(err)}`
    }
  } finally {
    if (request === requestId) loading.value = false
  }
}, { immediate: true })

onBeforeUnmount(() => { requestId += 1 })
</script>

<style scoped>
.notifications-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
  flex-wrap: wrap;
  padding: 20px;
}

.notifications-toolbar p {
  color: #697386;
}

.notifications-toolbar .v-input {
  flex: 1 1 260px;
  max-width: 400px;
}

.notification-counts {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}

.notification-content {
  min-width: 220px;
  max-width: 500px;
  padding: 12px 0;
  overflow-wrap: anywhere;
}

.notification-content p {
  margin-top: 4px;
  white-space: pre-wrap;
}
</style>
