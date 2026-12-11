<template>
  <div class="dashboard-layout">
    <!-- 🧭 Sidebar navigation (Dashboard menu) -->
    <DashboardSidebar
      v-model="drawerOpen"
      :active-section="activeSection"
      :active-sub-section="activeSubSection"
      @navigate="selectNavigation"
      @create-test="goToCreateTestRoute"
    />

    <!-- 📄 Main content area -->
    <v-main class="main-content">
      <v-container fluid class="pa-6">
        <!-- 🔹 Page header (dynamic title + subtitle with icon) -->
        <div class="content-header">
          <div
            class="d-flex align-center justify-space-between flex-wrap ga-3 mb-2"
          >
            <div class="d-flex align-center ga-3">
              <v-icon
                :icon="currentPageIcon"
                size="32"
                color="primary"
              ></v-icon>
              <h1 class="text-h4 font-weight-bold text-grey-darken-4">
                {{ currentPageTitle }}
              </h1>
            </div>
            <v-btn
              v-if="activeSection === 'dashboard'"
              ref="tourButton"
              variant="outlined"
              color="primary"
              prepend-icon="mdi-compass-outline"
              :disabled="tourLoading || tourActive"
              @click="startTour"
            >
              {{ $t('Dashboard.tour.takeTour') }}
            </v-btn>
          </div>
          <p class="text-h6 text-grey-darken-1">
            {{
              activeSection === 'studies'
                ? $t('pages.navigation.studiesSubtitle')
                : activeSection === 'templates'
                  ? $t('pages.navigation.templatesSubtitle')
                  : ''
            }}
          </p>
        </div>

        <!-- 🔸 Dynamic rendering of sections -->
        <div v-if="activeSection === 'dashboard'">
          <DashboardView :items="tests" :sessions="sessions" />
        </div>

        <div v-if="activeSection === 'studies'">
          <StudiesSection />
        </div>

        <div v-if="activeSection === 'sessions'">
          <SessionsSection :sessions="sessions" />
        </div>

        <div v-if="activeSection === 'templates'">
          <TemplatesSection />
        </div>

        <div v-if="activeSection === 'storage'">
          <StorageSection />
        </div>

        <div v-if="activeSection === 'agents'">
          <AgentsSection />
        </div>

        <div
          v-if="
            activeSection === 'community' &&
            activeSubSection === 'community-studies'
          "
        >
          <CommunityStudies />
        </div>

        <div
          v-if="
            activeSection === 'community' &&
            activeSubSection === 'community-templates'
          "
        >
          <CommunityTemplatesSection />
        </div>

        <div
          v-if="
            activeSection === 'community' &&
            activeSubSection === 'community-agents'
          "
        >
          <CommunityAgentsSection />
        </div>

        <div v-if="activeSection === 'notifications'">
          <NotificationPage />
        </div>

        <div v-if="activeSection === 'profile'">
          <ProfileView />
        </div>
      </v-container>
    </v-main>
    <DashboardTour
      v-if="tourActive"
      :key="store.getters.user?.id"
      :steps="tourSteps"
      :prepare-step="prepareTourStep"
      :restore-focus="tourButton?.$el"
      @close="closeTour"
    />
  </div>
</template>

<script setup>
/**
 * 🧩 Imports and setup
 * This view manages the entire dashboard layout, handling the sidebar navigation
 * and rendering the correct section based on the active selection.
 */
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useStore } from 'vuex'
import { useRouter, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useDisplay } from 'vuetify'
import DashboardTour from '@/features/dashboard/components/DashboardTour.vue'
import { useDashboardTour } from '@/features/dashboard/composables/useDashboardTour'

// Feature views
import ProfileView from '@/features/auth/views/ProfileView.vue'
import NotificationPage from '@/features/notifications/views/NotificationPage.vue'
import DashboardView from '@/features/dashboard/views/DashboardView.vue'

// Navigation and sections
import { DashboardSidebar } from '@/features/navigation/utils'
import SessionsSection from '../components/navbarSections/SessionsSection.vue'
import TemplatesSection from '../components/navbarSections/TemplatesSection.vue'
import StudiesSection from '../components/navbarSections/StudiesSection.vue'
import CommunityStudies from '../components/navbarSections/CommunityStudiesSection.vue'
import CommunityTemplatesSection from '../components/navbarSections/CommunityTemplatesSection.vue'
import StorageSection from '../components/navbarSections/StorageSection.vue'
import AgentsSection from '../components/navbarSections/AgentsSection.vue'
import CommunityAgentsSection from '../components/navbarSections/CommunityAgentsSection.vue'

// 🔹 State management
const store = useStore()
const router = useRouter()
const route = useRoute()
const { t } = useI18n()

// 🔸 UI and navigation state
const drawerOpen = ref(false)
const activeSection = ref('dashboard')
const activeSubSection = ref(null)
const tourButton = ref(null)
const { mobile } = useDisplay()
const initialDashboardLoading = ref(true)
const tourLoading = computed(
  () => initialDashboardLoading.value || Boolean(store.getters.loading),
)
const {
  active: tourActive,
  start: startTour,
  close: closeTour,
  prepareStep: prepareTourStep,
} = useDashboardTour({
  userId: computed(() => store.getters.user?.id),
  enabled: computed(
    () => route.path === '/admin' && activeSection.value === 'dashboard',
  ),
  loading: tourLoading,
  mobile,
  drawerOpen,
})
const tourSteps = computed(() =>
  ['overview', 'create', 'studies', 'templates', 'sessions', 'help'].map(
    (id) => ({
      id,
      target: `[data-dashboard-tour="${id}"]`,
      title: t(`Dashboard.tour.steps.${id}.title`),
      description: t(`Dashboard.tour.steps.${id}.description`),
      sidebar: ['create', 'studies', 'templates', 'sessions'].includes(id),
    }),
  ),
)

// 🔸 Data

let unsubscribeTests = null // Unsub function for real-time tests
let unsubscribeUserSessions = null

const sessions = computed(() => store.getters.sessions || [])

// 🔹 Dynamic page title
const currentPageTitle = computed(() => {
  switch (activeSection.value) {
    case 'dashboard':
      return t('pages.navigation.dashboard')
    case 'studies':
      return t('pages.navigation.studies')
    case 'sessions':
      return t('pages.navigation.sessions')
    case 'templates':
      return t('pages.navigation.templates')
    case 'storage':
      return t('navigation.storage')
    case 'agents':
      return t('navigation.agents')
    case 'notifications':
      return t('pages.navigation.notifications')
    case 'profile':
      return t('pages.navigation.profile')
    case 'community':
      if (activeSubSection.value === 'community-agents')
        return t('navigation.communityAgents')
      return activeSubSection.value === 'community-templates'
        ? t('pages.navigation.communityTemplates')
        : t('pages.navigation.communityStudies')
    default:
      return 'RUXAI Lab'
  }
})

// 🔹 Dynamic page icon
const currentPageIcon = computed(() => {
  switch (activeSection.value) {
    case 'dashboard':
      return 'mdi-view-dashboard'
    case 'studies':
      return 'mdi-flask'
    case 'sessions':
      return 'mdi-calendar-clock'
    case 'templates':
      return 'mdi-clipboard-text'
    case 'storage':
      return 'mdi-database'
    case 'agents':
      return 'mdi-robot-outline'
    case 'notifications':
      return 'mdi-bell'
    case 'profile':
      return 'mdi-account-circle'
    case 'community':
      if (activeSubSection.value === 'community-agents')
        return 'mdi-robot-outline'
      return activeSubSection.value === 'community-templates'
        ? 'mdi-file-document'
        : 'mdi-flask-outline'
    default:
      return 'mdi-view-dashboard'
  }
})

// 🔸 Vuex getters
const tests = computed(() => store.getters.tests || [])

/**
 * 🧭 Navigation logic
 * Handles sidebar section changes.
 */
const selectNavigation = (navigationData) => {
  const { sectionId, childId } = navigationData
  router.push({
    query: {
      ...route.query,
      section: sectionId,
      subsection: childId || undefined,
    },
  })
}

/**
 * 🚀 Navigation helpers
 */
const goToCreateTestRoute = () => router.push('/choose')

/**
 * 🔄 Data fetching
 */
const getMyPersonalTests = () => store.dispatch('getTestsAdminByUser')
const getPublicStudies = () => store.dispatch('getPublicStudies')
const getMyTemplates = () => store.dispatch('getTemplatesOfUser')
const getPublicTemplates = () => store.dispatch('getPublicTemplates')
const loadSessions = () => store.dispatch('fetchUserSessions')

/**
 * 🧭 Route watcher
 * Loads data depending on the current section.
 */
watch([activeSection, activeSubSection], async ([section, sub]) => {
  if (section !== 'sessions' && unsubscribeUserSessions) {
    unsubscribeUserSessions()
    unsubscribeUserSessions = null
  }

  switch (section) {
    case 'studies':
      await getMyPersonalTests()
      break
    case 'sessions':
      await loadSessions()
      unsubscribeUserSessions?.()
      unsubscribeUserSessions = await store.dispatch('subscribeUserSessions')
      break
    case 'templates':
      await getMyTemplates()
      break
    case 'storage':
      await getMyPersonalTests()
      break
    case 'community':
      if (sub === 'community-studies') await getPublicStudies()
      else if (sub === 'community-templates') await getPublicTemplates()
      break
  }
})

/**
 * 🧩 Lifecycle hooks
 */
onMounted(async () => {
  window.addEventListener('toggle-dashboard-drawer', handleToggleDrawer)
  window.addEventListener('change-section', handleChangeSection)

  // unsubscribeTests = await store.dispatch('bindMyTests');
  try {
    await Promise.all([getMyPersonalTests(), loadSessions()])
  } finally {
    initialDashboardLoading.value = false
  }

  // Load navigation state from query params
  if (route.query.section) {
    activeSection.value = route.query.section
    if (route.query.subsection) {
      activeSubSection.value = route.query.subsection
    }
  }
})

onUnmounted(() => {
  if (unsubscribeTests) unsubscribeTests()
  if (unsubscribeUserSessions) unsubscribeUserSessions()
  window.removeEventListener('toggle-dashboard-drawer', handleToggleDrawer)
  window.removeEventListener('change-section', handleChangeSection)
})

/**
 * 🎛️ Event handler to toggle sidebar drawer
 */
const handleToggleDrawer = () => {
  drawerOpen.value = !drawerOpen.value
}

/**
 * 🔀 Event handler to change the active section
 */
const handleChangeSection = (event) => {
  selectNavigation({ sectionId: event.detail })
}

// Reacts to route query changes for section/subsection
watch(
  () => route.query.section,
  (newSection) => {
    activeSection.value = newSection || 'dashboard'
  },
  { immediate: true },
)

watch(
  () => route.query.subsection,
  (newSubSection) => {
    if (newSubSection) activeSubSection.value = newSubSection
  },
  { immediate: true },
)
</script>

<style scoped>
.dashboard-layout {
  display: flex;
  min-height: 100vh;
  background-color: #f5f6fa;
}

.main-content {
  padding: 0;
  flex: 1;
  background-color: #fff;
}

.content-header {
  background-color: transparent;
  border-radius: 16px;
  padding: 1rem 0;
}
</style>
