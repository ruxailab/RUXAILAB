<template>
  <v-main class="user-detail-page">
    <v-container fluid class="user-detail-container">
      <v-btn
        class="mb-5"
        variant="text"
        prepend-icon="mdi-arrow-left"
        :to="{ name: 'Super Admin' }"
      >
        {{ $t('superAdminDashboard.backToUsers') }}
      </v-btn>

      <header class="user-heading">
        <div>
          <h1>{{ user?.username || $t('superAdminDashboard.unnamedUser') }}</h1>
          <p>{{ user?.email }}</p>
          <p class="user-id">{{ userId }}</p>
        </div>
        <div v-if="user" class="user-summary">
          <v-chip variant="tonal"
            >{{ $t('titles.accessLevel') }}:
            {{ user.accessLevel ?? '—' }}</v-chip
          >
          <v-chip variant="tonal">
            {{ $t('superAdminDashboard.storage') }}: {{ storageLabel }}
          </v-chip>
        </div>
      </header>

      <v-alert v-if="error" type="error" variant="tonal" class="mb-5">
        {{ error }}
      </v-alert>
      <v-progress-linear
        v-if="loading"
        indeterminate
        color="primary"
        class="mb-4"
      />

      <v-card variant="flat" class="user-content">
        <v-tabs v-model="tab" color="primary" show-arrows>
          <v-tab
            v-for="section in sections"
            :key="section.value"
            :value="section.value"
          >
            {{ section.title }}
            <v-chip
              v-if="section.count !== undefined"
              size="x-small"
              class="ml-2"
            >
              {{ section.count }}
            </v-chip>
          </v-tab>
        </v-tabs>
        <v-divider />

        <section v-if="tab === 'raw'" class="raw-section">
          <div class="raw-heading">
            <h2>{{ $t('superAdminDashboard.rawData') }}</h2>
            <v-btn
              v-if="rawStudyPath"
              variant="text"
              @click="rawStudyPath = ''"
            >
              {{ $t('superAdminDashboard.userRawData') }}
            </v-btn>
          </div>
          <p>{{ rawPath }}</p>
          <RawDataPanel :path="rawPath" />
        </section>
        <UserNotifications
          v-else-if="tab === 'notifications'"
          :user-id="userId"
        />
        <section v-else>
          <div class="table-toolbar">
            <p>{{ $t(`superAdminDashboard.userTabsDescription.${tab}`) }}</p>
            <v-text-field
              v-model="search"
              :label="$t('superAdminDashboard.searchStudies')"
              prepend-inner-icon="mdi-magnify"
              variant="outlined"
              density="comfortable"
              hide-details
              clearable
            />
          </div>
          <v-data-table
            :headers="headers"
            :items="visibleStudies"
            :search="search"
            :loading="loading"
            :items-per-page="8"
            class="user-studies-table"
          >
            <template #[`item.testTitle`]="{ item }">
              <div class="study-title">
                <v-icon
                  :icon="
                    getMethodDefinition(item.testType, item.subType)?.icon ||
                    'mdi-flask-outline'
                  "
                  size="20"
                />
                <div>
                  <strong>{{ item.testTitle || item.id }}</strong>
                  <small v-if="item.unavailable">{{
                    $t('superAdminDashboard.unavailableStudy')
                  }}</small>
                </div>
              </div>
            </template>
            <template #[`item.method`]="{ item }">{{
              methodLabel(item)
            }}</template>
            <template #[`item.associations`]="{ item }">
              <v-chip
                v-for="association in item.associations"
                :key="association"
                size="small"
                class="ma-1"
              >
                {{ $t(`superAdminDashboard.userAssociation.${association}`) }}
              </v-chip>
            </template>
            <template #[`item.invitations`]="{ item }">
              <v-chip
                v-for="(invitation, index) in item.invitations"
                :key="index"
                size="small"
                class="ma-1"
              >
                {{ $t(`superAdminDashboard.participantStatus.${invitation}`) }}
              </v-chip>
            </template>
            <template #[`item.actions`]="{ item }">
              <div class="row-actions">
                <v-btn
                  icon="mdi-code-json"
                  size="small"
                  variant="text"
                  :aria-label="$t('superAdminDashboard.viewRawData')"
                  @click="showStudyRawData(item)"
                />
                <v-btn
                  v-if="tab === 'results'"
                  icon="mdi-chart-box-outline"
                  size="small"
                  variant="text"
                  :disabled="item.unavailable || !resultsRoute(item)"
                  :to="item.unavailable ? undefined : resultsRoute(item)"
                  :aria-label="$t('superAdminDashboard.viewResults')"
                />
                <v-btn
                  v-else
                  icon="mdi-arrow-top-right"
                  size="small"
                  variant="text"
                  :disabled="item.unavailable || !managerRoute(item)"
                  :to="item.unavailable ? undefined : managerRoute(item)"
                  :aria-label="$t('superAdminDashboard.openStudy')"
                />
                <DeleteStudyButton
                  :study="item"
                  :disabled="item.unavailable"
                  @deleted="loadUser"
                />
              </div>
            </template>
            <template #no-data>{{
              $t('superAdminDashboard.noAssociatedStudies')
            }}</template>
            <template #no-results>{{
              $t('superAdminDashboard.noResults')
            }}</template>
          </v-data-table>
        </section>
      </v-card>
    </v-container>
  </v-main>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  collection,
  collectionGroup,
  doc,
  getDocFromServer,
  getDocsFromServer,
  or,
  query,
  where,
} from 'firebase/firestore'
import { db } from '@/app/plugins/firebase'
import {
  getMethodDefinition,
  getMethodManagerView,
  normalizeStudyType,
} from '@/shared/constants/methodDefinitions'
import { STUDY_ROLE } from '@/shared/utils/studyAccessPolicy'
import RawDataPanel from './RawDataPanel.vue'
import UserNotifications from './UserNotifications.vue'
import DeleteStudyButton from './DeleteStudyButton.vue'

const props = defineProps({ userId: { type: String, required: true } })
const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const user = ref(null)
const studies = ref([])
const participantRecords = ref({})
const loading = ref(false)
const error = ref('')
const search = ref('')
const rawStudyPath = ref('')
let requestId = 0

const tab = computed({
  get: () =>
    ['tests', 'results', 'invitations', 'notifications', 'raw'].includes(
      route.query.tab,
    )
      ? route.query.tab
      : 'tests',
  set: (value) => router.replace({ query: { ...route.query, tab: value } }),
})
const rawPath = computed(() => rawStudyPath.value || `users/${props.userId}`)
const storageLabel = computed(() => {
  let value = Math.max(0, Number(user.value?.storageUsageMB) || 0)
  const units = ['MB', 'GB', 'TB']
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${Math.round(value * 10) / 10} ${units[unit]}`
})
const matchesUser = (member) =>
  member?.userDocId
    ? member.userDocId === props.userId
    : Boolean(
        user.value?.email &&
        member?.email?.trim().toLowerCase() ===
          user.value.email.trim().toLowerCase(),
      )

function invitationStatus(member) {
  if (member.rejectedDate || member.status === 'rejected') return 'rejected'
  if (
    member.acceptedDate ||
    member.accepted === true ||
    member.status === 'accepted'
  )
    return 'accepted'
  return 'pending'
}

const userStudies = computed(() => {
  if (!user.value) return []
  const myTests = user.value.myTests || {}
  const myAnswers = user.value.myAnswers || {}
  const available = new Map(studies.value.map((study) => [study.id, study]))
  const ids = new Set([
    ...available.keys(),
    ...Object.keys(myTests),
    ...Object.keys(myAnswers),
  ])
  return [...ids].flatMap((id) => {
    const study = available.get(id)
    const owner = matchesUser(study?.testAdmin)
    const cooperators = study?.cooperators?.filter(matchesUser) || []
    const participants = participantRecords.value[id] || []
    const acceptedCooperator = cooperators.some(
      (member) => invitationStatus(member) === 'accepted',
    )
    const mappedRole = study?.studyRoleMap?.[props.userId]
    const studyType = normalizeStudyType(study?.testType)
    const hasTestMembership = Object.prototype.hasOwnProperty.call(myTests, id)
    const participantRole =
      studyType === 'USER'
        ? STUDY_ROLE.USER
        : ['HEURISTIC', 'CARD_SORTING', 'FOCUS_GROUP'].includes(studyType)
          ? STUDY_ROLE.EVALUATOR
          : null
    const mappedParticipant =
      !acceptedCooperator &&
      !hasTestMembership &&
      participantRole !== null &&
      mappedRole === participantRole
    const staff =
      acceptedCooperator ||
      (!participants.length && mappedRole != null && !mappedParticipant)
    const inTests = owner || hasTestMembership || staff
    // Older staff memberships lived in myAnswers; they are not participation results.
    const inResults =
      (Object.prototype.hasOwnProperty.call(myAnswers, id) &&
        (!staff || participants.length > 0)) ||
      participants.some((member) => invitationStatus(member) === 'accepted') ||
      mappedParticipant
    const invitations = [...cooperators, ...participants].map(invitationStatus)
    const associations = []
    if (owner) associations.push('owner')
    if (staff && !owner) associations.push('collaborator')
    if (hasTestMembership) associations.push('membership')
    if (inResults) associations.push('answerHistory')
    if (participants.length || mappedParticipant)
      associations.push('participant')
    if (!inTests && !inResults && !invitations.length) return []
    return [
      {
        ...(study || myTests[id] || myAnswers[id]),
        id,
        unavailable: !study,
        associations,
        invitations,
        inTests,
        inResults,
      },
    ]
  })
})
const testStudies = computed(() =>
  userStudies.value.filter((study) => study.inTests),
)
const resultStudies = computed(() =>
  userStudies.value.filter((study) => study.inResults),
)
const invitationStudies = computed(() =>
  userStudies.value.filter((study) => study.invitations.length),
)
const sections = computed(() => [
  {
    value: 'tests',
    title: t('superAdminDashboard.userTabs.tests'),
    count: testStudies.value.length,
  },
  {
    value: 'results',
    title: t('superAdminDashboard.userTabs.results'),
    count: resultStudies.value.length,
  },
  {
    value: 'invitations',
    title: t('superAdminDashboard.userTabs.invitations'),
    count: invitationStudies.value.length,
  },
  {
    value: 'notifications',
    title: t('superAdminDashboard.userTabs.notifications'),
  },
  { value: 'raw', title: t('superAdminDashboard.rawData') },
])
const visibleStudies = computed(() => {
  if (tab.value === 'results') return resultStudies.value
  if (tab.value === 'invitations') return invitationStudies.value
  return testStudies.value
})
const headers = computed(() => [
  { title: t('common.title'), key: 'testTitle' },
  { title: t('superAdminDashboard.method'), key: 'method', value: methodLabel },
  tab.value === 'invitations'
    ? {
        title: t('superAdminDashboard.studyStatusLabel'),
        key: 'invitations',
        sortable: false,
      }
    : {
        title: t('superAdminDashboard.association'),
        key: 'associations',
        sortable: false,
      },
  { title: t('titles.actions'), key: 'actions', sortable: false },
])

function methodLabel(study) {
  const definition = getMethodDefinition(study.testType, study.subType)
  return (
    (locale.value === 'es' ? definition?.name : definition?.nameEn) ||
    study.testType ||
    t('superAdminDashboard.unknownStudyType')
  )
}

function managerRoute(study) {
  const name = getMethodManagerView(study.testType, study.subType)
  return name ? { name, params: { id: study.id } } : undefined
}

function resultsRoute(study) {
  const names = {
    HEURISTICS: 'HeuristicAnswerView',
    CARD_SORTING: 'CardSortingAnswerView',
    USER_MODERATED: 'UserModeratedAnswersView',
    USER_UNMODERATED: 'UserUnmoderatedAnswersView',
    FOCUS_GROUP: 'FocusGroupAnswerView',
    ACCESSIBILITY_MANUAL: 'AccessibilityTestAnswers',
    ACCESSIBILITY_AUTOMATIC: 'AccessibilityAnswers',
  }
  const name = names[getMethodDefinition(study.testType, study.subType)?.id]
  return name ? { name, params: { id: study.id } } : undefined
}

function showStudyRawData(study) {
  rawStudyPath.value = `tests/${study.id}`
  tab.value = 'raw'
}

async function loadUser() {
  const request = ++requestId
  const userId = props.userId
  user.value = null
  studies.value = []
  participantRecords.value = {}
  rawStudyPath.value = ''
  error.value = ''
  loading.value = true
  try {
    const [profile, allStudies] = await Promise.all([
      getDocFromServer(doc(db, 'users', userId)),
      getDocsFromServer(collection(db, 'tests')),
    ])
    if (!profile.exists())
      throw new Error(t('superAdminDashboard.rawDataNotFound'))
    if (request !== requestId) return
    user.value = profile.data()
    studies.value = allStudies.docs.map((snapshot) => ({
      ...snapshot.data(),
      id: snapshot.id,
    }))
    const email = user.value.email
    const emails =
      typeof email === 'string'
        ? [
            ...new Set([email, email.trim(), email.trim().toLowerCase()]),
          ].filter(Boolean)
        : []
    const filters = [where('userDocId', '==', userId)]
    if (emails.length) filters.push(where('email', 'in', emails))
    const participants = await getDocsFromServer(
      query(
        collectionGroup(db, 'participants'),
        filters.length === 1 ? filters[0] : or(...filters),
      ),
    )
    if (request !== requestId) return
    const records = {}
    for (const snapshot of participants.docs) {
      const path = snapshot.ref.path.split('/')
      const participant = snapshot.data()
      if (path.length !== 4 || path[0] !== 'tests' || !matchesUser(participant))
        continue
      const studyId = path[1]
      if (!records[studyId]) records[studyId] = []
      records[studyId].push(participant)
    }
    participantRecords.value = records
  } catch (err) {
    if (request === requestId) {
      error.value = `${t('superAdminDashboard.userDetailsError')} ${err?.message || String(err)}`
    }
  } finally {
    if (request === requestId) loading.value = false
  }
}

watch(() => props.userId, loadUser, { immediate: true })
watch(tab, () => {
  search.value = ''
})
onBeforeUnmount(() => {
  requestId += 1
})
</script>

<style scoped>
.user-detail-page {
  min-height: 100vh;
  background: #f5f7fb;
}

.user-detail-container {
  max-width: 1440px;
  padding: 28px;
}

.user-heading,
.raw-heading,
.table-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
}

.user-heading {
  margin-bottom: 24px;
}

.user-heading h1 {
  font-size: 1.8rem;
  overflow-wrap: anywhere;
}

.user-heading p,
.table-toolbar p,
.raw-section p {
  color: #697386;
  overflow-wrap: anywhere;
}

.user-id {
  font-size: 0.8rem;
}

.user-summary,
.row-actions,
.study-title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.user-summary {
  flex-wrap: wrap;
}

.user-content {
  overflow: hidden;
  border: 1px solid #e8ebf3;
  border-radius: 18px;
}

.table-toolbar,
.raw-section {
  padding: 20px;
}

.table-toolbar .v-input {
  flex: 1 1 260px;
  max-width: 400px;
}

.study-title {
  min-width: 200px;
}

.study-title small {
  display: block;
  color: #697386;
}

.row-actions {
  justify-content: flex-end;
}

@media (max-width: 600px) {
  .user-detail-container {
    padding: 16px;
  }
}
</style>
