<template>
  <!-- Hold rendering until the session state arrives (and, for a scheduled
       session, until its roster has resolved) — otherwise a non-member could
       flash the lobby or the room itself before the membership gate below
       ever gets a chance to run -->
  <div
    v-if="!loaded || (sessionId && !rosterLoaded)"
    class="d-flex align-center justify-center"
    style="height: 100vh"
  >
    <v-progress-circular indeterminate color="primary" size="48" />
  </div>

  <!-- Session membership gate: checked before the lobby/room so a non-member
       is turned away regardless of whether the session has started yet —
       otherwise an idle scheduled session would show the lobby to anyone -->
  <v-container
    v-else-if="sessionAccessBlocked"
    class="d-flex align-center justify-center"
    style="height: 100vh"
  >
    <div class="text-center" style="max-width: 420px">
      <v-icon size="48" color="medium-emphasis" class="mb-3">
        mdi-account-cancel-outline
      </v-icon>
      <h2 class="text-h6 mb-2">
        {{ t('focusGroup.session.notAMemberTitle') }}
      </h2>
      <p class="text-body-2 text-medium-emphasis mb-4">
        {{ t('focusGroup.session.notAMemberHint') }}
      </p>
      <v-btn color="primary" variant="tonal" @click="goToDashboard">
        {{ t('focusGroup.session.backToDashboard') }}
      </v-btn>
    </div>
  </v-container>

  <v-container
    v-else-if="!nicknameConfirmed"
    class="d-flex align-center justify-center"
    style="height: 100vh"
  >
    <v-card class="pa-6" max-width="440" width="100%" rounded="lg">
      <v-icon icon="mdi-account-edit-outline" color="primary" size="32" />
      <h1 class="text-h6 mt-3">{{ t('focusGroup.session.nicknameTitle') }}</h1>
      <p class="text-body-2 text-medium-emphasis mt-2">
        {{ t('focusGroup.session.nicknameHint') }}
      </p>
      <v-text-field
        v-model="sessionNickname"
        :label="t('focusGroup.session.nicknameLabel')"
        autocomplete="nickname"
        maxlength="40"
        counter="40"
        autofocus
        class="mt-4"
        @keydown.enter.prevent="confirmNickname"
      />
      <v-btn
        color="primary"
        block
        :disabled="!sessionNickname.trim()"
        @click="confirmNickname"
      >
        {{ t('focusGroup.session.continueToSession') }}
      </v-btn>
    </v-card>
  </v-container>

  <!-- Lobby: branded welcome shown before the session is live and after it ends -->
  <SessionLobby
    v-else-if="!isLive"
    :title="test?.testTitle"
    :description="test?.testDescription"
    :status="status"
    :is-facilitator="isFacilitator"
    :has-topics="hasTopics"
    :participant-count="connectedCount"
    :starting="starting"
    @start="onStart"
  />

  <!-- Consent gate: sits between the lobby and the discussion, mirroring the
       moderated test where consent follows the welcome step -->
  <v-container v-else-if="needsConsent" class="pa-6">
    <ConsentStep
      :test-title="test?.testTitle"
      :consent-text="consentText"
      :full-name-model="fullName"
      :consent-completed-model="consentAccepted"
      @update:full-name-model="(val) => (fullName = val)"
      @update:consent-completed-model="(val) => (consentAccepted = val)"
      @continue="onConsentAccept"
      @decline-consent="onConsentDecline"
    />
  </v-container>

  <!-- Live session — a fixed, full-viewport layout in the spirit of a video-call
       app: a slim top bar, a stage that fills the screen and scales with the
       number of people, its control dock beneath it, and a full-height tabbed
       side panel. Nothing scrolls the page; the stage and each panel scroll on
       their own. -->
  <div v-else class="fg-live">
    <header class="fg-topbar">
      <v-btn
        icon="mdi-arrow-left"
        variant="text"
        density="comfortable"
        :title="t('focusGroup.session.backToDashboard')"
        @click="goToDashboard"
      />
      <div class="fg-topbar-title">
        <span class="fg-topbar-name">
          {{ test?.testTitle || t('focusGroup.dashboard.typeLabel') }}
        </span>
        <span class="fg-topbar-meta">
          <span class="fg-live-dot" :class="`fg-live-dot--${status}`"></span>
          {{ t(`focusGroup.session.status.${status}`) }}
          <template v-if="currentTopic">
            <span class="fg-meta-sep">•</span>
            {{
              t('focusGroup.session.topicProgress', {
                current: currentTopicIndex + 1,
                total: topicCount,
              })
            }}
          </template>
        </span>
      </div>
      <div v-if="isInBreakout" class="fg-topbar-breakout">
        <v-chip
          size="small"
          color="primary"
          variant="tonal"
          prepend-icon="mdi-call-split"
          class="fg-topbar-breakout-group"
        >
          {{
            t('focusGroup.session.breakoutInGroup', {
              name: myBreakoutGroupName,
            })
          }}
        </v-chip>
        <v-btn
          v-if="!isFacilitatorPresentInMyGroup"
          size="small"
          variant="tonal"
          :color="myGroupHelpPending ? 'success' : 'error'"
          :prepend-icon="myGroupHelpPending ? 'mdi-check' : 'mdi-hand-back-left'"
          class="text-none"
          :disabled="myGroupHelpPending"
          @click="onCallFacilitator"
        >
          {{
            myGroupHelpPending
              ? t('focusGroup.session.breakoutHelpSent')
              : t('focusGroup.session.breakoutCallFacilitator')
          }}
        </v-btn>
      </div>
      <div
        v-if="isInBreakout && breakout?.broadcast?.text"
        class="fg-topbar-broadcast"
        :title="breakout.broadcast.text"
      >
        <v-icon size="16">mdi-bullhorn-outline</v-icon>
        <span>{{ breakout.broadcast.text }}</span>
      </div>
      <v-spacer />
      <v-btn
        v-if="isFacilitator && status === 'live' && !focusGroupStartedAt"
        color="primary"
        variant="flat"
        prepend-icon="mdi-play-circle-outline"
        class="text-none me-2"
        :loading="startingFocusGroup"
        @click="onStartFocusGroup"
      >
        {{ t('focusGroup.session.startFocusGroup') }}
      </v-btn>
      <div class="fg-topbar-time">
        <SessionTimer
          v-if="currentTopic && timerFallbackMs > 0"
          :timer="timerForTopic"
          :fallback-ms="timerFallbackMs"
          :is-facilitator="isFacilitator"
          @play="onTimerPlay"
          @pause="onTimerPause"
          @reset="onTimerReset"
        />
        <div v-if="focusGroupStartedAt" class="fg-session-elapsed">
          <v-icon size="16">mdi-clock-time-four-outline</v-icon>
          <span>{{ t('focusGroup.session.elapsed') }}</span>
          <span>{{ elapsedSessionDisplay }}</span>
        </div>
      </div>
      <v-btn
        v-if="isFacilitator && activePromptText"
        size="small"
        variant="tonal"
        prepend-icon="mdi-eye-off-outline"
        class="text-none me-2"
        :title="t('focusGroup.session.stopShowingQuestion')"
        @click="onClearPrompt"
      >
        {{ t('focusGroup.session.stopShowingQuestion') }}
      </v-btn>
      <v-chip
        :color="roleColor"
        variant="tonal"
        :prepend-icon="roleIcon"
        size="small"
      >
        {{ roleLabel }}
      </v-chip>
    </header>

    <div class="fg-body">
      <!-- Stage column: the stage plus its control dock, side by side with the
           full-height panel. -->
      <div class="fg-stage-col">
        <main class="fg-stage-area">
          <div v-if="isObserver" class="fg-observer-strip">
            <v-icon size="16" class="me-1">mdi-eye-outline</v-icon>
            {{ t('focusGroup.session.observerModeHint') }}
          </div>

          <!-- Staff: hop between breakout rooms + see raised hands. -->
          <BreakoutRoomsBar
            v-if="isStaff && breakout?.active"
            :breakout="breakout"
            :visiting-group-id="visitingGroupId"
            @visit="onVisitGroup"
            @return-to-main="onReturnToMain"
          />

          <CurrentQuestion
            v-if="!focusGroupStartedAt || stageMode === 'stimulus'"
            :text="activePromptText"
            :can-clear="isFacilitator"
            @clear="onClearPrompt"
          />

          <div class="fg-stage-body">
            <div
              v-if="focusGroupStartedAt && activePromptText && stageMode !== 'stimulus' && !screenShareFeeds.length"
              class="fg-presentation-layout"
              :class="{ 'fg-presentation-layout--video': videoEnabled }"
            >
              <section class="fg-prompt-canvas" aria-live="polite">
                <v-btn
                  v-if="isFacilitator && activePromptText"
                  class="fg-prompt-clear"
                  icon="mdi-close"
                  size="small"
                  variant="text"
                  :title="t('focusGroup.session.clearQuestion')"
                  @click="onClearPrompt"
                />
                <div class="fg-prompt-content">
                  <div class="fg-prompt-eyebrow">
                    <v-icon size="18">mdi-comment-question-outline</v-icon>
                    {{ t('focusGroup.session.currentQuestion') }}
                  </div>
                  <h1 v-if="activePromptText" class="fg-prompt-text">
                    {{ activePromptText }}
                  </h1>
                  <div v-else class="fg-prompt-waiting">
                    <v-icon size="40" class="mb-3">mdi-message-question-outline</v-icon>
                    <p>{{ t('focusGroup.session.waitingForPrompt') }}</p>
                    <small v-if="isFacilitator">
                      {{ t('focusGroup.session.askPromptFromGuide') }}
                    </small>
                  </div>
                  <div v-if="currentTopic" class="fg-prompt-topic">
                    {{ currentTopic.title || t('focusGroup.session.untitledTopic') }}
                  </div>
                </div>
              </section>
              <SessionVideoStage
                v-if="videoEnabled"
                class="fg-video-rail"
                :remote-participants="remoteParticipants"
                :screen-share-feeds="screenShareFeeds"
                :local-state="localVideoState"
                :connection-error="connectionError"
                :presence-roles="participants"
                :recent-speaker-ids="recentSpeakerIds"
                :page-size="3"
                :set-local-video="setLocalVideo"
                :set-remote-video="setRemoteVideoElement"
                :set-screen-video="setScreenShareVideoElement"
              />
            </div>
            <StimulusStage
              v-else-if="stageMode === 'stimulus'"
              class="fg-fill"
              :stimulus="resolvedStimulus"
              :can-clear="isFacilitator"
              @clear="onClearStimulus"
            />
            <SessionVideoStage
              v-else-if="stageMode === 'video'"
              class="fg-fill"
              :remote-participants="remoteParticipants"
              :screen-share-feeds="screenShareFeeds"
              :local-state="localVideoState"
              :connection-error="connectionError"
              :presence-roles="participants"
              :recent-speaker-ids="recentSpeakerIds"
              :set-local-video="setLocalVideo"
              :set-remote-video="setRemoteVideoElement"
              :set-screen-video="setScreenShareVideoElement"
            />
            <TopicDiscussion
              v-else
              class="fg-fill"
              :messages="activeMessages"
              :current-user-id="user?.id"
              :can-post="canPost"
              :sending="sending"
              @send="onSend"
            />
          </div>
        </main>

        <!-- Control dock -->
        <div class="fg-controls">
          <div class="fg-control-bar">
            <template v-if="showMediaControls">
              <v-tooltip
                location="top"
                :text="
                  isMicrophoneEnabled
                    ? t('focusGroup.session.muteMicrophone')
                    : t('focusGroup.session.unmuteMicrophone')
                "
              >
                <template #activator="{ props: tip }">
                  <v-btn
                    v-bind="tip"
                    class="fg-round"
                    :class="{ 'fg-round-off': !isMicrophoneEnabled }"
                    :icon="
                      isMicrophoneEnabled
                        ? 'mdi-microphone'
                        : 'mdi-microphone-off'
                    "
                    @click="toggleMicrophone"
                  />
                </template>
              </v-tooltip>
              <v-tooltip
                location="top"
                :text="
                  isCameraEnabled
                    ? t('focusGroup.session.turnCameraOff')
                    : t('focusGroup.session.turnCameraOn')
                "
              >
                <template #activator="{ props: tip }">
                  <v-btn
                    v-bind="tip"
                    class="fg-round"
                    :class="{ 'fg-round-off': !isCameraEnabled }"
                    :icon="isCameraEnabled ? 'mdi-video' : 'mdi-video-off'"
                    @click="toggleCamera"
                  />
                </template>
              </v-tooltip>
              <v-tooltip
                v-if="isFacilitator"
                location="top"
                :text="
                  isSharingScreen
                    ? t('focusGroup.session.stopSharingScreen')
                    : t('focusGroup.session.shareScreen')
                "
              >
                <template #activator="{ props: tip }">
                  <v-btn
                    v-bind="tip"
                    class="fg-round"
                    :class="{ 'fg-round-active': isSharingScreen }"
                    icon="mdi-monitor-share"
                    @click="toggleScreenShare"
                  />
                </template>
              </v-tooltip>
              <div class="fg-control-divider" />
            </template>

            <template v-if="isFacilitator">
              <v-btn
                v-if="status === 'idle'"
                class="fg-pill"
                color="white"
                variant="flat"
                prepend-icon="mdi-play"
                :disabled="topicCount === 0"
                @click="onStart"
              >
                {{ t('focusGroup.session.startSession') }}
              </v-btn>

              <template v-else-if="status === 'live'">
                <v-tooltip
                  location="top"
                  :text="t('focusGroup.session.previous')"
                >
                  <template #activator="{ props: tip }">
                    <v-btn
                      v-bind="tip"
                      class="fg-round"
                      icon="mdi-chevron-left"
                      :disabled="currentTopicIndex <= 0"
                      @click="onPrev"
                    />
                  </template>
                </v-tooltip>
                <span class="text-white text-body-2 mx-1 fg-nowrap">
                  {{
                    t('focusGroup.session.topicProgress', {
                      current: currentTopicIndex + 1,
                      total: topicCount,
                    })
                  }}
                </span>
                <v-tooltip location="top" :text="t('focusGroup.session.next')">
                  <template #activator="{ props: tip }">
                    <v-btn
                      v-bind="tip"
                      class="fg-round"
                      icon="mdi-chevron-right"
                      :disabled="currentTopicIndex >= topicCount - 1"
                      @click="onNext"
                    />
                  </template>
                </v-tooltip>
                <v-btn
                  class="fg-pill fg-pill-danger ms-2"
                  prepend-icon="mdi-stop"
                  :loading="finalizing"
                  @click="onEnd"
                >
                  {{ t('focusGroup.session.endSession') }}
                </v-btn>
              </template>

              <v-btn
                v-else-if="canRetryFinalization"
                class="fg-pill"
                color="white"
                variant="flat"
                :loading="finalizing"
                @click="onEnd"
              >
                {{ t('focusGroup.session.retryFinalization') }}
              </v-btn>

              <span v-else class="text-white text-body-2">
                {{
                  t(
                    finalizing
                      ? 'focusGroup.session.finalizingSession'
                      : 'focusGroup.session.sessionEnded',
                  )
                }}
              </span>
            </template>

            <span v-else class="text-white text-body-2 text-truncate fg-nowrap">
              {{
                currentTopic?.title ||
                t('focusGroup.session.waitingParticipant')
              }}
            </span>

            <div class="fg-control-divider" />

            <v-tooltip
              location="top"
              :text="t('focusGroup.session.discussion')"
            >
              <template #activator="{ props: tip }">
                <v-btn
                  v-bind="tip"
                  class="fg-round"
                  :class="{
                    'fg-round-active': showPanel && panelTab === 'discussion',
                  }"
                  icon="mdi-message-text"
                  @click="togglePanelTab('discussion')"
                />
              </template>
            </v-tooltip>
            <v-tooltip
              location="top"
              :text="t('focusGroup.session.participants')"
            >
              <template #activator="{ props: tip }">
                <v-btn
                  v-bind="tip"
                  class="fg-round fg-participants-button"
                  :class="{
                    'fg-round-active': showPanel && panelTab === 'people',
                  }"
                  @click="togglePanelTab('people')"
                >
                  <v-icon>mdi-account-group</v-icon>
                  <span v-if="connectedCount > 0" class="fg-participants-count">
                    {{ connectedCount }}
                  </span>
                </v-btn>
              </template>
            </v-tooltip>
            <v-menu
              v-if="isFacilitator && videoEnabled"
              location="top"
              :close-on-content-click="false"
            >
              <template #activator="{ props: menuProps }">
                <v-tooltip location="top" :text="t('focusGroup.session.breakout')">
                  <template #activator="{ props: tip }">
                    <v-btn
                      v-bind="{ ...tip, ...menuProps }"
                      class="fg-round"
                      :class="{ 'fg-round-active': breakout?.active }"
                      icon="mdi-call-split"
                    />
                  </template>
                </v-tooltip>
              </template>

              <v-card min-width="260" class="pa-3">
                <template v-if="!breakout?.active">
                  <p class="text-body-2 text-medium-emphasis mb-2">
                    {{ t('focusGroup.session.breakoutIntro') }}
                  </p>
                  <template v-if="canStartBreakout">
                    <v-text-field
                      v-model.number="quickBreakoutGroupCount"
                      type="number"
                      :min="2"
                      :max="maxBreakoutGroups"
                      density="compact"
                      variant="outlined"
                      persistent-hint
                      :hint="t('focusGroup.session.breakoutGroupCountHint')"
                      :label="t('focusGroup.session.breakoutGroupCount')"
                      class="mb-3"
                    />
                    <v-btn
                      color="primary"
                      variant="flat"
                      block
                      prepend-icon="mdi-call-split"
                      class="text-none"
                      @click="onStartBreakout(quickBreakoutGroupCount)"
                    >
                      {{ t('focusGroup.session.breakoutStart') }}
                    </v-btn>
                  </template>
                  <p v-else class="text-caption text-medium-emphasis mb-0">
                    {{
                      eligibleBreakoutParticipants.length === 0
                        ? t('focusGroup.session.breakoutNoParticipants')
                        : t('focusGroup.session.breakoutTooFewParticipants')
                    }}
                  </p>
                </template>
                <template v-else>
                  <p class="text-body-2 mb-3">
                    {{
                      t('focusGroup.session.breakoutActiveSummary', {
                        count: Object.keys(breakout.groups || {}).length,
                      })
                    }}
                  </p>
                  <v-btn
                    variant="tonal"
                    block
                    class="text-none mb-2"
                    prepend-icon="mdi-cog-outline"
                    @click="togglePanelTab('breakout')"
                  >
                    {{ t('focusGroup.session.breakoutManage') }}
                  </v-btn>
                  <v-btn
                    variant="tonal"
                    color="error"
                    block
                    class="text-none"
                    prepend-icon="mdi-call-merge"
                    @click="onRecallBreakout"
                  >
                    {{ t('focusGroup.session.breakoutRecall') }}
                  </v-btn>
                </template>
              </v-card>
            </v-menu>
          </div>
        </div>
      </div>

      <!-- Full-height side panel -->
      <aside v-if="showPanel" class="fg-panel">
        <div class="fg-panel-tabs">
          <button
            v-for="tab in panelTabs"
            :key="tab.key"
            type="button"
            class="fg-tab"
            :class="{ 'fg-tab--active': panelTab === tab.key }"
            @click="panelTab = tab.key"
          >
            <v-icon size="18">{{ tab.icon }}</v-icon>
            <span>{{ t(tab.label) }}</span>
          </button>
          <v-spacer />
          <v-btn
            icon="mdi-close"
            size="small"
            variant="text"
            @click="showPanel = false"
          />
        </div>

        <div class="fg-panel-body">
          <TopicDiscussion
            v-if="panelTab === 'discussion'"
            class="fg-fill"
            :messages="activeMessages"
            :current-user-id="user?.id"
            :can-post="canPost"
            :sending="sending"
            @send="onSend"
          />

          <div v-else-if="panelTab === 'people'" class="fg-panel-scroll">
            <div class="fg-panel-count">
              {{ t('focusGroup.session.participants') }}
              <span class="text-medium-emphasis">
                {{ connectedCount }}/{{ participantCount }}
              </span>
            </div>
            <ParticipantList
              :participants="participants"
              :responded-ids="respondedIds"
              :current-user-id="user?.id"
              :participation="participationByUser"
              :is-facilitator="isFacilitator"
            />
          </div>

          <div v-else-if="panelTab === 'guide'" class="fg-panel-scroll">
            <TopicPanel
              v-if="currentTopic"
              :topic="currentTopic"
              :index="currentTopicIndex"
              :total="topicCount"
              :is-facilitator="true"
              :current-prompt-text="activePromptText"
              @ask="onAsk"
            />
            <p v-else class="text-body-2 text-medium-emphasis pa-2 mb-0">
              {{ t('focusGroup.session.waitingParticipant') }}
            </p>
          </div>

          <div v-else-if="panelTab === 'stimuli'" class="fg-panel-scroll">
            <StimulusPanel
              :stimuli="stimuli"
              :current-topic-id="currentTopicId"
              :presented-stimulus-id="currentStimulus?.stimulusId ?? null"
              @present="onPresentStimulus"
              @clear="onClearStimulus"
            />
          </div>

          <div v-else-if="panelTab === 'breakout'" class="fg-panel-scroll">
            <BreakoutPanel
              :breakout="breakout"
              :eligible-participants="eligibleBreakoutParticipants"
              :timer="timer"
              :messages="messages"
              @start="onStartBreakout"
              @reassign="onReassignBreakout"
              @broadcast="onBroadcastBreakout"
              @recall="onRecallBreakout"
              @play="onBreakoutTimerPlay"
              @pause="onBreakoutTimerPause"
              @reset="onBreakoutTimerReset"
            />
          </div>

          <div v-else-if="panelTab === 'notes'" class="fg-fill fg-notes">
            <ObservatorNotes
              v-model="observerNotes"
              :context-label="currentTopic?.title || ''"
              :context-id="currentTopicId || ''"
              @save="onSaveNotes"
            />
          </div>

          <div v-else-if="panelTab === 'backroom'" class="fg-fill d-flex flex-column">
            <p class="text-caption text-medium-emphasis pa-2 mb-0 flex-grow-0">
              {{ t('focusGroup.session.backroomHint') }}
            </p>
            <TopicDiscussion
              class="fg-fill"
              :messages="backroomMessages"
              :current-user-id="user?.id"
              :can-post="canPostBackroom"
              :sending="backroomSending"
              @send="onSendBackroom"
            />
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter, onBeforeRouteUpdate } from 'vue-router'
import { useStore } from 'vuex'
import { useI18n } from 'vue-i18n'
import { useDisplay } from 'vuetify'
import { Track } from 'livekit-client'
import { ACCESS_LEVEL, normalizeAccessLevel } from '@/shared/utils/accessLevel'
import { useLiveKitRoom } from '@/shared/components/videoCall/composables/useLiveKitRoom'
import { useFocusGroupSession } from '@/ux/FocusGroup/composables/useFocusGroupSession'
import { useFocusGroupFinalization } from '@/ux/FocusGroup/composables/useFocusGroupFinalization'
import { useSpeakingTime } from '@/ux/FocusGroup/composables/useSpeakingTime'
import { computeParticipation } from '@/ux/FocusGroup/utils/participation'
import {
  canEnterFocusGroupSession,
  formatElapsedSessionTime,
  isFocusGroupParticipant,
  normalizeSessionNickname,
} from '@/ux/FocusGroup/utils/sessionRoles'
import { mergeFinalObserverNotes } from '@/ux/FocusGroup/utils/observerNotes'
import { logFocusGroupSessionEvent } from '@/ux/FocusGroup/utils/sessionLogging'
import SessionLobby from '@/ux/FocusGroup/components/session/SessionLobby.vue'
import SessionVideoStage from '@/ux/FocusGroup/components/session/SessionVideoStage.vue'
import TopicPanel from '@/ux/FocusGroup/components/session/TopicPanel.vue'
import SessionTimer from '@/ux/FocusGroup/components/session/SessionTimer.vue'
import CurrentQuestion from '@/ux/FocusGroup/components/session/CurrentQuestion.vue'
import StimulusPanel from '@/ux/FocusGroup/components/session/StimulusPanel.vue'
import StimulusStage from '@/ux/FocusGroup/components/session/StimulusStage.vue'
import TopicDiscussion from '@/ux/FocusGroup/components/session/TopicDiscussion.vue'
import ParticipantList from '@/ux/FocusGroup/components/session/ParticipantList.vue'
import BreakoutPanel from '@/ux/FocusGroup/components/session/BreakoutPanel.vue'
import BreakoutRoomsBar from '@/ux/FocusGroup/components/session/BreakoutRoomsBar.vue'
import ObservatorNotes from '@/ux/UserTest/components/ObservatorNotes.vue'
import ConsentStep from '@/shared/components/steps/ConsentStep.vue'
import SessionController from '@/shared/controllers/SessionController'
import {
  splitIntoGroups,
  reassignParticipant,
  maxGroupCount,
} from '@/ux/FocusGroup/utils/breakoutGroups'

const store = useStore()
const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const { mdAndUp } = useDisplay()

// Side panel: open by default on desktop, hidden on mobile so the stage stays
// front and centre. The active tab is kept valid by a watcher below.
const showPanel = ref(mdAndUp.value)
const panelTab = ref('discussion')

const studyId = route.params.id
// The scheduled session being run, from the launch link. Each session gets its
// OWN live room — `${studyId}-${sessionId}` — so two sessions of the same study
// can run at once without sharing presence, chat, video, or breakout state. No
// `?session=` means the legacy open room keyed by the study alone. Read once at
// setup: launching a session always arrives from the Sessions list (a separate
// route), so the view re-mounts fresh per session.
const sessionId = route.query.session || null
const roomId = sessionId ? `${studyId}-${sessionId}` : studyId

// `sessionId`/`roomId` above are captured once at setup, not reactive — and
// Vue Router reuses this component instance when only the `?session=` query
// changes (same route, same :id param), so navigating from one session's
// live link straight to another's would otherwise leave every subscription
// (RTDB room, roster, LiveKit call) pointed at the OLD session while the URL
// shows the new one. Force a hard reload in that one case so everything
// re-initializes cleanly, rather than teaching every piece of state here to
// react to a changing session id.
onBeforeRouteUpdate((to) => {
  if (to.query.session !== route.query.session) {
    window.location.assign(to.fullPath)
    return false
  }
})
const {
  status,
  focusGroupStartedAt,
  currentTopicIndex,
  participants,
  messages,
  consents,
  currentPrompt,
  notes,
  timer,
  currentStimulus,
  breakout,
  backroomMessages: rtdbBackroomMessages,
  loaded,
  isLive,
  isEnded,
  startSession,
  startFocusGroup,
  goToTopic,
  endSession,
  joinPresence,
  setPresenceBreakoutGroup,
  leavePresence,
  recordConsent,
  askPrompt,
  clearPrompt,
  presentStimulus,
  clearStimulus,
  saveNotes,
  getObserverNotes,
  playTimer,
  pauseTimer,
  resetTimer,
  sendMessage,
  setBreakoutState,
  sendBackroomMessage,
  setBreakoutHelp,
  subscribe,
  subscribeBackroom,
  toSessionRecord,
} = useFocusGroupSession(roomId)

const user = computed(() => store.getters.user)
const acceptedStudyParticipant = ref(null)
const sessionNickname = ref('')
const nicknameConfirmed = ref(false)
const confirmNickname = () => {
  const nickname = normalizeSessionNickname(sessionNickname.value)
  if (!nickname) return
  sessionNickname.value = nickname
  nicknameConfirmed.value = true
  enterSession()
}
const test = computed(() => store.getters.test)

const sending = ref(false)
const starting = ref(false)
const startingFocusGroup = ref(false)

// --- Session configuration selected by the facilitator on the Test screen ---
const sessionConfig = computed(() => test.value?.config ?? {})
const consentText = computed(() => sessionConfig.value.consentText ?? '')
// Quill stores empty content as markup such as "<p><br></p>", so strip tags
// before treating the form as authored.
const hasConsentText = computed(
  () => consentText.value.replace(/<[^>]*>/g, '').trim().length > 0,
)
const allowParticipantChat = computed(
  () => sessionConfig.value.allowParticipantChat !== false,
)

// --- Consent ---
const fullName = ref('')
const consentAccepted = ref(null)
const hasConsented = computed(
  () => consents.value?.[user.value?.id]?.accepted === true,
)

// --- Discussion guide ---
const discussionGuide = computed(() =>
  Array.isArray(test.value?.discussionGuide) ? test.value.discussionGuide : [],
)
const topicCount = computed(() => discussionGuide.value.length)
const hasTopics = computed(() => topicCount.value > 0)
const currentTopic = computed(
  () => discussionGuide.value[currentTopicIndex.value] ?? null,
)
const currentTopicId = computed(() => currentTopic.value?.id ?? null)

// --- Stimuli ---
const stimuli = computed(() =>
  Array.isArray(test.value?.stimuli) ? test.value.stimuli : [],
)
// The client resolves the presented stimulus locally: RTDB only syncs the id.
const resolvedStimulus = computed(() => {
  const stimulusId = currentStimulus.value?.stimulusId
  if (!stimulusId) return null
  return stimuli.value.find((item) => item.id === stimulusId) ?? null
})

// `test.stimuli` is fetched once on mount, not live-synced. A stimulus added
// to the library after a participant/observer already joined the session is
// invisible to them until something refreshes the study — so a presented id
// that isn't resolvable locally means the library is stale, not that nothing
// was presented. Re-fetch once to pick it up.
watch(
  () => currentStimulus.value?.stimulusId,
  (stimulusId) => {
    if (!stimulusId) return
    const known = stimuli.value.some((item) => item.id === stimulusId)
    if (!known) {
      if (sessionId) {
        store.dispatch('getStudyForSession', { studyId, sessionId })
      } else {
        store.dispatch('getStudy', { id: studyId })
      }
    }
  },
)

// The active question shown to everyone, scoped to the current topic so a stale
// prompt from a previous topic never leaks onto the next one.
const activePromptText = computed(() =>
  currentPrompt.value?.topicId === currentTopicId.value
    ? (currentPrompt.value?.text ?? '')
    : '',
)

// --- Topic timer ---
const timerFallbackMs = computed(
  () => (currentTopic.value?.durationMinutes || 0) * 60000,
)
const clockNow = ref(Date.now())
let sessionClockInterval = null
onMounted(() => {
  sessionClockInterval = setInterval(() => {
    clockNow.value = Date.now()
  }, 1000)
})
onUnmounted(() => {
  if (sessionClockInterval) clearInterval(sessionClockInterval)
})
const elapsedSessionDisplay = computed(() => {
  const stopAt = isEnded.value ? (endedAt.value || clockNow.value) : clockNow.value
  return formatElapsedSessionTime(focusGroupStartedAt.value, stopAt)
})
// Only use the shared timer when it belongs to the current topic; otherwise the
// display falls back to the topic's full planned duration (paused).
const timerForTopic = computed(() =>
  timer.value?.topicId === currentTopicId.value ? timer.value : null,
)
const onTimerPlay = (remainingMs) =>
  playTimer({ topicId: currentTopicId.value, remainingMs })
const onTimerPause = (remainingMs) =>
  pauseTimer({ topicId: currentTopicId.value, remainingMs })
const onTimerReset = () =>
  resetTimer({
    topicId: currentTopicId.value,
    durationMs: timerFallbackMs.value,
  })

// --- Role resolution (mirrors ManagerView) ---
const accessLevel = computed(() => {
  const currentUser = user.value
  const currentTest = test.value
  if (!currentUser) return ACCESS_LEVEL.GUEST
  if (currentUser.accessLevel === 0) return ACCESS_LEVEL.ADMIN
  if (currentTest?.testAdmin?.userDocId === currentUser.id)
    return ACCESS_LEVEL.ADMIN
  // Participant invite links grant study-level membership in the participants
  // subcollection, not in `cooperators`. Load that accepted record so the
  // legacy/open Focus Group room doesn't mislabel invitees as observers.
  if (acceptedStudyParticipant.value) {
    return acceptedStudyParticipant.value.accessLevel ?? ACCESS_LEVEL.EVALUATOR
  }
  const coop = currentTest?.cooperators?.find(
    (c) => c.userDocId === currentUser.id,
  )
  if (coop?.accepted === true) return coop.accessLevel
  return ACCESS_LEVEL.GUEST
})

// --- Session membership: the launched session defines who takes part ---
// This live room IS a specific scheduled session (see `roomId`), so its roster
// is loaded once from Firestore by `sessionId`. Its staff + participant lists
// drive both who may enter and who counts as a participant. No session id means
// the legacy open room, where membership isn't enforced. Declared before the
// role computeds because `isParticipant` consults the roster.
const activeSession = ref(null)
// The roster load is async; hold the membership gate closed-open decision until
// it resolves so a member never flashes the "not part of this session" notice.
const rosterLoaded = ref(false)
onMounted(async () => {
  if (!sessionId) {
    rosterLoaded.value = true
    return
  }
  try {
    activeSession.value = await store.dispatch('getSession', {
      studyId,
      sessionId,
    })
  } catch {
    activeSession.value = null
  } finally {
    rosterLoaded.value = true
  }
})

// Is the current user named in a roster list — by account id, or by invite
// email (participantEmails is a plain string array, so it's wrapped first)?
const namedInRoster = (list) => {
  const uid = user.value?.id || user.value?.uid
  const email = (user.value?.email || '').trim().toLowerCase()
  return (list || []).some((member) => {
    const entry = typeof member === 'string' ? { email: member } : member
    return (
      (entry?.userDocId && entry.userDocId === uid) ||
      (entry?.email && email && entry.email.trim().toLowerCase() === email)
    )
  })
}
// A participant invited to this session counts as a participant even when they
// aren't a study cooperator — participants live in their own list, not the
// cooperators one (matching how the other study types separate the two).
const isRosterParticipant = computed(
  () =>
    !!activeSession.value &&
    (namedInRoster(activeSession.value.participants) ||
      namedInRoster(activeSession.value.participantEmails)),
)

// A cooperator assigned to run THIS session (staff[].role, set per-session in
// the Sessions dialog) takes that role here regardless of their overall
// cooperator accessLevel — the session's own roster is the source of truth
// for who facilitates/observes a given session, not just their study-wide role.
const sessionStaffRole = computed(() => {
  const entry = (activeSession.value?.staff || []).find((member) => {
    const uid = user.value?.id || user.value?.uid
    const email = (user.value?.email || '').trim().toLowerCase()
    return (
      (member?.userDocId && member.userDocId === uid) ||
      (member?.email && email && member.email.trim().toLowerCase() === email)
    )
  })
  return entry?.role ?? null
})

const isFacilitator = computed(
  () =>
    accessLevel.value === ACCESS_LEVEL.ADMIN ||
    sessionStaffRole.value === 'FACILITATOR',
)
const isParticipant = computed(() =>
  isFocusGroupParticipant({
    isFacilitator: isFacilitator.value,
    hasScheduledSession: !!sessionId,
    isSessionParticipant: isRosterParticipant.value,
    isAcceptedStudyParticipant: !!acceptedStudyParticipant.value,
    accessLevel: accessLevel.value,
  }),
)
// Anyone who is neither running the session nor taking part in it observes it:
// a dedicated OBSERVATOR cooperator, but also any signed-in viewer who opens
// the session link without a posting role. This mirrors roleLabel, so the
// "Observer" badge and the observer tools (notes pad, observing strip) always
// agree instead of the badge showing while the tools stay hidden.
const isObserver = computed(() => !isFacilitator.value && !isParticipant.value)
// LiveKit media permissions and private backroom rules must follow this
// session's resolved role, not the user's study-wide cooperator role.
const sessionAccessLevel = computed(() => {
  if (isFacilitator.value) return ACCESS_LEVEL.ADMIN
  if (isParticipant.value) return ACCESS_LEVEL.EVALUATOR
  return ACCESS_LEVEL.OBSERVATOR
})

// Only the actual study owner (or a platform super-admin) bypasses the
// roster unconditionally — the "selected roster only" contract still applies
// to a co-facilitator: a cooperator with study-wide ADMIN access who was NOT
// assigned to THIS session is a member only via `sessionStaffRole` below,
// same as anyone else. `isFacilitator` (used for the UI once someone is
// already in) stays broader on purpose; this is deliberately narrower.
const isStudyOwner = computed(() => {
  const currentUser = user.value
  if (!currentUser) return false
  if (currentUser.accessLevel === 0) return true
  return test.value?.testAdmin?.userDocId === currentUser.id
})

// A user belongs to this session when named in its staff or participant
// roster. The study owner always has access; a legacy open room (no session
// id at all) isn't gated — but a scheduled session that failed to load or was
// deleted fails CLOSED, not open, so a broken lookup can't be used to sneak in.
const isSessionMember = computed(() => {
  if (isStudyOwner.value) return true
  if (!sessionId) return true
  const session = activeSession.value
  if (!session) return false
  return (
    namedInRoster(session.staff) ||
    namedInRoster(session.participants) ||
    namedInRoster(session.participantEmails)
  )
})

// Block entry when this room is a scheduled session and the viewer isn't on its
// roster: they see a "not part of this session" notice instead of joining.
const sessionAccessBlocked = computed(
  () => !!sessionId && rosterLoaded.value && !isSessionMember.value,
)

// Facilitator and participants can post; observers read the discussion only.
// Participant posting also depends on chat being enabled for this session.
const canPost = computed(
  () =>
    isFacilitator.value || (isParticipant.value && allowParticipantChat.value),
)
const roleLabel = computed(() => {
  if (isFacilitator.value) return t('focusGroup.session.roleFacilitator')
  if (isParticipant.value) return t('focusGroup.session.roleParticipant')
  return t('focusGroup.session.roleObserver')
})
// Role badge styling, shared visual language with ParticipantList so a person's
// own role in the header matches how they appear in the roster.
const roleIcon = computed(() => {
  if (isFacilitator.value) return 'mdi-account-star'
  if (isObserver.value) return 'mdi-eye'
  return 'mdi-account'
})
const roleColor = computed(() => {
  if (isFacilitator.value) return 'blue'
  if (isObserver.value) return 'orange'
  return 'green'
})

// Only participants consent. This matches the moderated test, where the
// moderator is pinned to the video call and so never sees the consent step:
// consent is for the people being researched, not the research team. Also
// requires authored consent text, so a study with the flag on but no form is
// not blocked behind an empty screen.
const needsConsent = computed(
  () =>
    isParticipant.value &&
    sessionConfig.value.requireConsent === true &&
    hasConsentText.value &&
    !hasConsented.value,
)

// --- Video call (LiveKit) ---
// Reuses the moderated transport composable as-is; FG only owns the
// presentation (tile stage + control bar buttons). Opt-in per study.
const videoEnabled = computed(
  () => sessionConfig.value.enableVideoCall === true,
)

// A presented stimulus takes over the stage from the video call or discussion,
// the same way a screen share would — everyone should be looking at the same
// thing. Camera tiles simply hide while a stimulus is up (no PiP yet).
const stageMode = computed(() => {
  if (screenShareFeeds.value.length) return 'video'
  if (resolvedStimulus.value) return 'stimulus'
  if (videoEnabled.value) return 'video'
  return 'discussion'
})

// Resolves which breakout group (if any) the current participant is in.
// Declared here, ahead of `effectiveRoomId` below, because the eager
// `watch(effectiveRoomId, ...)` further down evaluates its getter during
// setup — a reference to a later `const` would throw a TDZ ReferenceError.
const myBreakoutGroupId = computed(() => {
  if (!isParticipant.value || !breakout.value?.active) return null
  const groups = breakout.value.groups ?? {}
  const entry = Object.entries(groups).find(([, group]) =>
    (group.participantIds ?? []).includes(user.value?.id),
  )
  return entry?.[0] ?? null
})
const isFacilitatorPresentInMyGroup = computed(() => {
  const isFacilitatorPresence = (presence) =>
    normalizeAccessLevel(presence?.accessLevel) === ACCESS_LEVEL.ADMIN ||
    presence?.role === t('focusGroup.session.roleFacilitator') ||
    String(presence?.role ?? '').toUpperCase() === 'FACILITATOR'

  const inSharedPresence = Object.values(participants.value || {}).some(
    (presence) =>
      presence?.connected === true &&
      presence?.breakoutGroupId === myBreakoutGroupId.value &&
      isFacilitatorPresence(presence),
  )
  if (inSharedPresence) return true

  // The LiveKit room itself is a second source of truth. It covers clients
  // whose presence update is delayed or stale while the facilitator is
  // already connected to this breakout room.
  return remoteParticipants.value.some((participant) =>
    isFacilitatorPresence(participants.value?.[participant.identity]),
  )
})

// Staff (facilitator/observer) can drop into any breakout group's room to
// check in on it; this holds the group they're currently visiting, null when
// they're in the main room. Only meaningful for staff — participants are
// routed by their assignment (`myBreakoutGroupId`) instead.
const visitingGroupId = ref(null)
// A visit only makes sense while a breakout is live, so clear it on recall so
// the room falls back to the main one automatically.
watch(
  () => breakout.value?.active,
  (active) => {
    if (!active) {
      visitingGroupId.value = null
      if (isFacilitator.value) {
        setPresenceBreakoutGroup({ userId: user.value?.id, groupId: null })
      }
    }
  },
)

// A participant assigned to an active breakout group connects to that group's
// own LiveKit room; a staff member visiting a group connects to that room too;
// everyone else stays in the main room.
const effectiveRoomId = computed(() => {
  const groupId = myBreakoutGroupId.value ?? visitingGroupId.value
  return groupId ? `${roomId}-breakout-${groupId}` : roomId
})

// Side-panel tabs, in reading order: the facilitator's guide, the discussion,
// then the people roster. Discussion remains available after the guided prompt
// takes over the stage, including sessions without video enabled.
const panelTabs = computed(() => {
  const tabs = []
  if (isFacilitator.value)
    tabs.push({
      key: 'guide',
      icon: 'mdi-script-text-outline',
      label: 'focusGroup.session.guide',
    })
  if (isFacilitator.value && stimuli.value.length > 0)
    tabs.push({
      key: 'stimuli',
      icon: 'mdi-image-multiple-outline',
      label: 'focusGroup.session.stimuli',
    })
  // Breakout rooms split video/audio into isolated LiveKit rooms, so they
  // only make sense when the session has video enabled.
  if (isFacilitator.value && videoEnabled.value)
    tabs.push({
      key: 'breakout',
      icon: 'mdi-call-split',
      label: 'focusGroup.session.breakout',
    })
  tabs.push({
    key: 'discussion',
    icon: 'mdi-message-text-outline',
    label: 'focusGroup.session.discussion',
  })
  tabs.push({
    key: 'people',
    icon: 'mdi-account-group',
    label: 'focusGroup.session.participants',
  })
  // Observers/note-takers get a private notes pad, reusing the moderated tool.
  if (isObserver.value)
    tabs.push({
      key: 'notes',
      icon: 'mdi-notebook-edit-outline',
      label: 'focusGroup.session.notes',
    })
  // Private facilitator+observer channel — participants never see it exists.
  if (isFacilitator.value || isObserver.value)
    tabs.push({
      key: 'backroom',
      icon: 'mdi-shield-lock-outline',
      label: 'focusGroup.session.backroom',
    })
  return tabs
})
// Keep the active tab valid; prefer the discussion, else the first tab.
watch(
  panelTabs,
  (tabs) => {
    if (!tabs.some((item) => item.key === panelTab.value))
      panelTab.value = tabs.some((item) => item.key === 'discussion')
        ? 'discussion'
        : (tabs[0]?.key ?? 'people')
  },
  { immediate: true },
)
const togglePanelTab = (tab) => {
  if (showPanel.value && panelTab.value === tab) {
    showPanel.value = false
  } else {
    panelTab.value = tab
    showPanel.value = true
  }
}

const {
  room: callRoom,
  callStarted,
  isConnecting: isCallConnecting,
  isObservator: isCallObservator,
  isCameraEnabled,
  isMicrophoneEnabled,
  isSharingScreen,
  remoteParticipants,
  screenShareFeeds,
  connectionError,
  localVideoElement,
  connect: connectCall,
  disconnect: disconnectCall,
  toggleCamera,
  toggleMicrophone,
  toggleScreenShare,
  setRemoteVideoElement,
  setScreenShareVideoElement,
} = useLiveKitRoom({
  testId: effectiveRoomId,
  userId: computed(() => user.value?.id),
  displayName: computed(() => sessionNickname.value),
  accessLevel: sessionAccessLevel,
  cooperators: computed(() => test.value?.cooperators || []),
  // Attendees join a Focus Group session muted/camera-off and opt in,
  // rather than immediately broadcasting to everyone on connect.
  autoEnableMedia: false,
})

// Accumulated LiveKit active-speaker time per identity, feeding the
// facilitator-only participation indicator alongside message counts — see
// participationByUser below.
const { speakingMs, recentSpeakerIds } = useSpeakingTime(callRoom)

const localVideoState = computed(() => ({
  identity: user.value?.id ?? '',
  name: sessionNickname.value,
  isObservator: isCallObservator.value,
  isCameraEnabled: isCameraEnabled.value,
  isMicrophoneEnabled: isMicrophoneEnabled.value,
}))

const showMediaControls = computed(
  () => videoEnabled.value && callStarted.value && !isCallObservator.value,
)

// Mirrors setLocalVideoRef in the moderated view: reattach the camera track
// when the local <video> element remounts (e.g. after a tile grid reflow).
const setLocalVideo = (el) => {
  if (localVideoElement.value === el) return
  localVideoElement.value = el
  if (!el || !callRoom.value) return
  const camPub = callRoom.value.localParticipant?.getTrackPublication(
    Track.Source.Camera,
  )
  if (camPub?.track) camPub.track.attach(el)
}

// Join once the discussion is actually reachable: session live, consent
// settled, the user resolved, and — for a scheduled session — the roster
// resolved and this viewer on it. Gating the connect (not just the presence)
// is what keeps a blocked participant out of the LiveKit room, so the
// facilitator never sees them. The composable ignores repeat calls.
const shouldConnectVideo = computed(
  () =>
    videoEnabled.value &&
    isLive.value &&
    nicknameConfirmed.value &&
    !needsConsent.value &&
    !!user.value?.id &&
    (!sessionId || rosterLoaded.value) &&
    !sessionAccessBlocked.value,
)
watch(
  shouldConnectVideo,
  async (ready) => {
    if (!ready) return
    try {
      await connectCall()
    } catch {
      // Video is best-effort: the error surfaces via connectionError and the
      // chat keeps working.
    }
  },
  { immediate: true },
)
watch(isEnded, (ended) => {
  if (ended) disconnectCall()
})
// Entering or leaving a breakout group changes which LiveKit room this
// client should be in; move the existing call across rather than waiting
// for a fresh mount. No-ops if a call was never started.
watch(effectiveRoomId, async (next, previous) => {
  if (!previous || next === previous) return
  if (!callStarted.value && !isCallConnecting.value) return
  await disconnectCall()
  try {
    await connectCall()
  } catch {
    // Best-effort, same as the initial connect above.
  }
})

// --- Presence ---
const participantCount = computed(
  () => Object.keys(participants.value || {}).length,
)
const connectedCount = computed(
  () =>
    Object.values(participants.value || {}).filter((p) => p?.connected === true)
      .length,
)

// --- Discussion messages for the current topic (chronological) ---
const currentMessages = computed(() => {
  const byTopic = messages.value?.[currentTopicId.value] ?? {}
  return Object.entries(byTopic)
    .map(([id, value]) => ({
      id,
      userId: value?.userId ?? '',
      name: value?.name ?? '',
      text: value?.text ?? '',
      timestamp: value?.timestamp ?? 0,
    }))
    .sort((a, b) => a.timestamp - b.timestamp)
})
// participants who have posted at least one message for the current topic
const respondedIds = computed(() => [
  ...new Set(currentMessages.value.map((m) => m.userId)),
])

// Facilitator-only signal: each participant's share of the session's
// overall activity — messages sent (all topics) blended with LiveKit
// speaking time, so a participant who mostly talks isn't invisible next to
// one who mostly types.
const participationByUser = computed(() =>
  computeParticipation({
    messages: messages.value,
    speakingMs: speakingMs.value,
  }),
)

// --- Breakout rooms ---
// Only participants get split into groups; the facilitator stays in the main
// room to monitor/broadcast/recall, and observers stay put too (they watch,
// they don't work in groups).
const eligibleBreakoutParticipants = computed(() =>
  Object.entries(participants.value || {})
    .filter(
      ([, p]) =>
        p?.connected === true &&
        (p?.accessLevel === ACCESS_LEVEL.EVALUATOR ||
          p?.role === t('focusGroup.session.roleParticipant')),
    )
    .map(([id, p]) => ({ id, name: p?.name || '' })),
)
// Backs the quick-start menu on the control bar, a shortcut for starting a
// split without opening the side panel; the panel's own BreakoutPanel form
// still exists for managing an already-active split.
const maxBreakoutGroups = computed(() =>
  maxGroupCount(eligibleBreakoutParticipants.value.map((p) => p.id)),
)
// A "split" into 1 group is a no-op — everyone stays together — so it takes
// at least 2 groups of 2 (4 participants) for the feature to mean anything.
const canStartBreakout = computed(() => maxBreakoutGroups.value >= 2)
const quickBreakoutGroupCount = ref(2)
watch(maxBreakoutGroups, (max) => {
  if (quickBreakoutGroupCount.value > max) quickBreakoutGroupCount.value = max
})
const isInBreakout = computed(() => myBreakoutGroupId.value !== null)
const myBreakoutGroupName = computed(
  () => breakout.value?.groups?.[myBreakoutGroupId.value]?.name ?? '',
)

const onStartBreakout = (groupCount) => {
  if (!canStartBreakout.value) return
  const groups = splitIntoGroups(
    eligibleBreakoutParticipants.value.map((p) => p.id),
    groupCount,
  )
  setBreakoutState({ active: true, groups, broadcast: null })
}
const onReassignBreakout = ({ userId, groupId }) => {
  if (!breakout.value) return
  const groups = reassignParticipant(breakout.value.groups, userId, groupId)
  setBreakoutState({ ...breakout.value, groups })
}
const onBroadcastBreakout = (text) => {
  if (!breakout.value) return
  setBreakoutState({
    ...breakout.value,
    broadcast: { text, sentAt: Date.now() },
  })
}
const onRecallBreakout = () => {
  setBreakoutState({ active: false, groups: {}, broadcast: null })
}
const onBreakoutTimerPlay = (remainingMs) =>
  playTimer({ topicId: 'breakout', remainingMs })
const onBreakoutTimerPause = (remainingMs) =>
  pauseTimer({ topicId: 'breakout', remainingMs })
const onBreakoutTimerReset = () =>
  resetTimer({ topicId: 'breakout', durationMs: 10 * 60 * 1000 })

// --- Staff room visits + "call the facilitator" alerts ---
// Both facilitator and observer count as staff who can drop into rooms.
const isStaff = computed(() => isFacilitator.value || isObserver.value)

// A staff member drops into a group's room; the facilitator answering a call
// also clears that group's raised hand in the same action.
const onVisitGroup = async (groupId) => {
  visitingGroupId.value = groupId
  if (isFacilitator.value) {
    if (breakout.value?.groups?.[groupId]?.help) {
      await setBreakoutHelp({ groupId, help: null })
    }
    await setPresenceBreakoutGroup({ userId: user.value?.id, groupId })
  }
}
const onReturnToMain = async () => {
  const previousGroupId = visitingGroupId.value
  visitingGroupId.value = null
  if (isFacilitator.value) {
    if (previousGroupId && breakout.value?.groups?.[previousGroupId]?.help) {
      await setBreakoutHelp({ groupId: previousGroupId, help: null })
    }
    await setPresenceBreakoutGroup({ userId: user.value?.id, groupId: null })
  }
}

// The current participant's own group has a pending call, so the button can
// read "notified" instead of letting them stack duplicate requests.
const myGroupHelpPending = computed(
  () => !!breakout.value?.groups?.[myBreakoutGroupId.value]?.help,
)
watch(
  [isFacilitatorPresentInMyGroup, myGroupHelpPending],
  ([facilitatorPresent, helpPending]) => {
    if (
      isParticipant.value &&
      facilitatorPresent &&
      helpPending &&
      myBreakoutGroupId.value
    ) {
      setBreakoutHelp({ groupId: myBreakoutGroupId.value, help: null })
    }
  },
)
const onCallFacilitator = () => {
  if (!myBreakoutGroupId.value || myGroupHelpPending.value) return
  setBreakoutHelp({
    groupId: myBreakoutGroupId.value,
    help: {
      requestedBy: user.value?.id ?? '',
      name: sessionNickname.value,
      at: Date.now(),
    },
  })
}

// Nudge the facilitator when a room newly raises its hand, so they notice even
// while looking at another panel; the rooms bar keeps the standing indicator.
watch(
  () =>
    Object.entries(breakout.value?.groups ?? {})
      .filter(([, group]) => group?.help)
      .map(([groupId]) => groupId)
      .join(','),
  (nowIds, wasIds) => {
    if (!isFacilitator.value) return
    const previous = new Set((wasIds || '').split(',').filter(Boolean))
    Object.entries(breakout.value?.groups ?? {}).forEach(([groupId, group]) => {
      if (group?.help && !previous.has(groupId)) {
        store.commit('SET_TOAST', {
          message: t('focusGroup.session.breakoutHelpRequested', {
            group: group.name,
          }),
          type: 'warning',
        })
      }
    })
  },
)

// The stage/panel discussion swaps to a participant's breakout-group chat
// while they're in one, reusing the exact per-topic messages plumbing above
// via a synthetic topic id — no new RTDB shape, no new UI component.
const activeChatTopicId = computed(() =>
  isInBreakout.value ? `breakout-${myBreakoutGroupId.value}` : currentTopicId.value,
)
const activeMessages = computed(() => {
  const byTopic = messages.value?.[activeChatTopicId.value] ?? {}
  return Object.entries(byTopic)
    .map(([id, value]) => ({
      id,
      userId: value?.userId ?? '',
      name: value?.name ?? '',
      text: value?.text ?? '',
      timestamp: value?.timestamp ?? 0,
    }))
    .sort((a, b) => a.timestamp - b.timestamp)
})

// --- Observer backroom ---
// A private facilitator+observer channel, separate from the main discussion,
// backed by its own top-level RTDB path (focusGroupBackroom/{studyId} — see
// useFocusGroupSession.js) rather than nested under the main session tree,
// so its read access can actually be denied to participants and not just
// hidden by the UI. Only subscribed for facilitator/observer — see the
// subscribeBackroom() call in onMounted below.
const canPostBackroom = computed(() => isFacilitator.value || isObserver.value)
const backroomMessages = computed(() => {
  return Object.entries(rtdbBackroomMessages.value ?? {})
    .map(([id, value]) => ({
      id,
      userId: value?.userId ?? '',
      name: value?.name ?? '',
      text: value?.text ?? '',
      timestamp: value?.timestamp ?? 0,
    }))
    .sort((a, b) => a.timestamp - b.timestamp)
})
const backroomSending = ref(false)
const onSendBackroom = async (text) => {
  if (!text?.trim() || !canPostBackroom.value) return
  backroomSending.value = true
  try {
    await sendBackroomMessage({
      userId: user.value?.id,
      name: sessionNickname.value,
      text: text.trim(),
    })
  } finally {
    backroomSending.value = false
  }
}

// --- Facilitator actions ---
const onStart = async () => {
  starting.value = true
  try {
    await startSession(user.value?.id)
    void logFocusGroupSessionEvent({
      studyId,
      sessionId,
      eventType: 'SESSION_STARTED',
    })
  } finally {
    starting.value = false
  }
}
const onStartFocusGroup = async () => {
  startingFocusGroup.value = true
  try {
    await startFocusGroup()
  } finally {
    startingFocusGroup.value = false
  }
}
const onPrev = () => {
  if (currentTopicIndex.value > 0) goToTopic(currentTopicIndex.value - 1)
}
const onNext = () => {
  if (currentTopicIndex.value < topicCount.value - 1)
    goToTopic(currentTopicIndex.value + 1)
}
const { finalizing, canRetryFinalization, finalizeSession } =
  useFocusGroupFinalization({
    closeRoom: async () => {
      if (!test.value?.answersDocId || !toSessionRecord().sessionId) {
        throw new Error('Focus group session is missing a results destination')
      }
      // Flush the observer's latest local edit before taking the final snapshot.
      const userId = user.value?.id
      if (userId && isObserver.value) {
        observerNotes.value = observerNotes.value.map((note) => ({
          ...note,
          observerName: sessionNickname.value,
        }))
        await saveNotes({ userId, notes: observerNotes.value })
      }
      if (!isEnded.value) await endSession()
    },
    captureRecord: async () => {
      // Read from RTDB; the facilitator's listener may still be catching up.
      const persistedNotes = await getObserverNotes().catch(() => ({}))
      return {
        answersDocId: test.value?.answersDocId,
        session: {
          ...toSessionRecord(),
          notes: mergeFinalObserverNotes(notes.value, persistedNotes, {
            userId: user.value?.id,
            isObserver: isObserver.value,
            observerNotes: observerNotes.value,
          }),
          endedAt: Date.now(),
        },
      }
    },
    saveRecord: (record) => store.dispatch('endFocusGroupSession', record),
    finishScheduledSession: async () => {
      if (!sessionId) return
      const lifecycleResult =
        await new SessionController().markFocusGroupSessionEnded({
          studyId,
          sessionId,
        })
      if (!lifecycleResult.success) throw lifecycleResult.error
      void logFocusGroupSessionEvent({
        studyId,
        sessionId,
        eventType: 'SESSION_ENDED',
      })
    },
  })

const onEnd = async () => {
  try {
    if (!(await finalizeSession())) return
    store.commit('SET_TOAST', {
      message: t('focusGroup.session.sessionSaved'),
      type: 'success',
    })
  } catch {
    store.commit('SET_TOAST', {
      message: t('errors.globalError'),
      type: 'error',
    })
  }
}

// --- Post a message to the current topic discussion ---
const onSend = async (text) => {
  if (!activeChatTopicId.value || !text?.trim()) return
  sending.value = true
  try {
    await sendMessage({
      topicId: activeChatTopicId.value,
      userId: user.value?.id,
      name: sessionNickname.value,
      text: text.trim(),
    })
  } finally {
    sending.value = false
  }
}

// Facilitator surfaces a prompt as the current question (or retires it).
const onAsk = (prompt) => {
  if (!currentTopicId.value || !prompt?.trim()) return
  askPrompt({ text: prompt.trim(), topicId: currentTopicId.value })
}
const onClearPrompt = () => clearPrompt()

// Facilitator presents a stimulus to everyone (or stops presenting).
const onPresentStimulus = (stimulusId) =>
  presentStimulus({ stimulusId, topicId: currentTopicId.value })
const onClearStimulus = () => clearStimulus()

// --- Observer notes (reuses the moderated ObservatorNotes tool) ---
const observerNotes = ref([])
let notesSeeded = false
// Seed once from any persisted notes so a refresh keeps the observer's pad.
watch(
  () => notes.value?.[user.value?.id],
  (stored) => {
    if (!notesSeeded && Array.isArray(stored) && stored.length) {
      observerNotes.value = [...stored]
      notesSeeded = true
    }
  },
  { immediate: true },
)
const onSaveNotes = async () => {
  if (!user.value?.id) return
  try {
    const notesWithNickname = observerNotes.value.map((note) => ({
      ...note,
      observerName: sessionNickname.value,
    }))
    observerNotes.value = notesWithNickname
    await saveNotes({ userId: user.value.id, notes: notesWithNickname })
  } catch {
    store.commit('SET_TOAST', {
      message: t('errors.globalError'),
      type: 'error',
    })
  }
}

const goToDashboard = () => {
  disconnectCall()
  leavePresence(user.value?.id)
  const destination = isParticipant.value
    ? { name: 'Admin', query: { section: 'sessions' } }
    : `/focusGroup/dashboard/${studyId}`
  router.push(destination).catch(() => {})
}

// --- Consent handlers ---
const joined = ref(false)

// Idempotent, so presence is only ever claimed once per mount.
const enterSession = async () => {
  if (
    joined.value ||
    !nicknameConfirmed.value ||
    !canEnterFocusGroupSession({
      userId: user.value?.id,
      nickname: sessionNickname.value,
    })
  )
    return
  // Wait for a scheduled session's roster to resolve, then only claim presence
  // if this viewer is on it — a blocked participant never appears in the room.
  if (sessionId && !rosterLoaded.value) return
  if (sessionAccessBlocked.value) return
  joined.value = true
  await joinPresence({
    userId: user.value?.id,
    name: sessionNickname.value,
    role: roleLabel.value,
    accessLevel: sessionAccessLevel.value,
  })
}
// The roster loads a beat after mount, so the mount-time enterSession() may
// bail out early; retry once it resolves in this viewer's favour.
watch(rosterLoaded, (resolved) => {
  if (resolved && !sessionAccessBlocked.value) enterSession()
})

// The roster loads a beat after mount, so a non-member may have already claimed
// presence and connected; drop them the moment the gate resolves against them.
watch(sessionAccessBlocked, (blocked) => {
  if (blocked && joined.value) {
    joined.value = false
    leavePresence(user.value?.id)
    disconnectCall()
  }
})

const onConsentAccept = async () => {
  await recordConsent({
    userId: user.value?.id,
    name: fullName.value,
    accepted: true,
  })
}

const onConsentDecline = async () => {
  await recordConsent({
    userId: user.value?.id,
    name: fullName.value,
    accepted: false,
  })
  // Drop out of the room rather than lingering as a present-but-unconsented
  // attendee.
  await leavePresence(user.value?.id)
  store.commit('SET_TOAST', {
    message: t('focusGroup.session.consentDeclined'),
    type: 'info',
  })
  router.push(`/focusGroup/dashboard/${studyId}`).catch(() => {})
}

// Only facilitator/observer can actually read this path (see
// database.rules.json) — participants never subscribe, both because they
// have nothing to read there and to avoid a permission_denied listener
// error on every participant's client. A watcher rather than a one-time
// mount-time check: isObserver/isFacilitator depend on accessLevel, which
// resolves once `user` (the auth getter) and the fetched study are both
// populated — not guaranteed to have settled by the exact synchronous
// instant onMounted reaches this line, so a plain `if` check here could
// permanently miss a role that resolves a tick later.
watch(
  () => isFacilitator.value || isObserver.value,
  (canReadBackroom) => {
    if (canReadBackroom) subscribeBackroom()
  },
  { immediate: true },
)

onMounted(async () => {
  if (sessionId) {
    await store.dispatch('getStudyForSession', { studyId, sessionId })
  } else {
    await store.dispatch('getStudy', { id: studyId })
  }
  if (user.value?.id) {
    acceptedStudyParticipant.value = await store
      .dispatch('getAcceptedStudyParticipant', {
        studyId,
        userId: user.value.id,
      })
      .catch(() => null)
  }
  subscribe()
  // Presence is claimed once the attendee has chosen a session nickname.
  await enterSession()
})
</script>

<style scoped>
/* --- Live session shell: fixed viewport, page never scrolls --- */
.fg-live {
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
  background: rgb(var(--v-theme-background));
}

/* Top bar */
.fg-topbar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 12px;
  height: 60px;
  padding: 0 16px;
  border-bottom: 1px solid rgba(var(--v-border-color), 0.12);
}

.fg-topbar-title {
  display: flex;
  flex-direction: column;
  flex: 0 1 auto;
  min-width: 120px;
  line-height: 1.25;
}

.fg-topbar-breakout {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 6px;
}

.fg-topbar-breakout-group {
  max-width: 210px;
}

.fg-topbar-time {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 8px;
}

.fg-topbar-breakout-group :deep(.v-chip__content) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.fg-topbar-broadcast {
  display: flex;
  flex: 0 1 260px;
  min-width: 0;
  align-items: center;
  gap: 6px;
  overflow: hidden;
  padding: 6px 10px;
  border: 1px solid rgba(13, 59, 94, 0.15);
  border-radius: 8px;
  color: #123d61;
  background: #eaf3fc;
  font-size: 0.82rem;
}

.fg-topbar-broadcast span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.fg-topbar-name {
  font-size: 1rem;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fg-topbar-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.8rem;
  color: rgba(var(--v-theme-on-surface), 0.6);
}

.fg-session-elapsed {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 0.82rem;
  font-variant-numeric: tabular-nums;
  color: rgba(var(--v-theme-on-surface), 0.72);
}

.fg-meta-sep {
  opacity: 0.5;
}

.fg-live-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: rgba(var(--v-theme-on-surface), 0.4);
}

.fg-live-dot--live {
  background: #2e7d32;
  box-shadow: 0 0 0 3px rgba(46, 125, 50, 0.18);
}

/* Body: stage column + full-height panel */
.fg-body {
  position: relative;
  flex: 1 1 auto;
  display: flex;
  min-height: 0;
  overflow: hidden;
}

.fg-stage-col {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.fg-stage-area {
  position: relative;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  padding: 16px;
  gap: 12px;
}

.fg-observer-strip {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  padding: 8px 12px;
  border-radius: 10px;
  font-size: 0.85rem;
  color: rgb(var(--v-theme-info));
  background: rgba(var(--v-theme-info), 0.1);
}

.fg-stage-body {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
}

.fg-presentation-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  width: 100%;
  min-width: 0;
  min-height: 0;
}

.fg-presentation-layout--video {
  grid-template-columns: minmax(0, 1fr) minmax(220px, 28%);
}

.fg-prompt-canvas {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: auto;
  padding: clamp(16px, 3vw, 48px);
  border: 1px solid rgba(var(--v-border-color), 0.15);
  border-radius: 20px;
  background: rgb(var(--v-theme-surface));
  text-align: center;
}

.fg-prompt-content {
  flex: 0 0 auto;
  width: 100%;
  margin-block: auto;
}

.fg-prompt-clear {
  position: absolute;
  top: 12px;
  right: 12px;
}

.fg-prompt-eyebrow,
.fg-prompt-topic {
  color: rgba(var(--v-theme-on-surface), 0.62);
  font-weight: 600;
}

.fg-prompt-eyebrow {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-bottom: clamp(12px, 2vh, 24px);
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

.fg-prompt-text {
  max-width: 1100px;
  margin: 0 auto;
  font-size: clamp(1.35rem, min(3.4vw, 5.4vh), 3.5rem);
  line-height: 1.12;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.fg-prompt-waiting {
  color: rgba(var(--v-theme-on-surface), 0.55);
  font-size: clamp(1.1rem, 2vw, 1.6rem);
}

.fg-prompt-topic {
  margin-top: clamp(16px, 2.5vh, 28px);
}

.fg-video-rail {
  overflow: auto;
}

@media (max-width: 800px) {
  .fg-topbar {
    height: auto;
    min-height: 60px;
    flex-wrap: wrap;
    padding: 8px 12px;
  }

  .fg-topbar-title {
    flex: 1 1 35%;
  }

  .fg-topbar-breakout {
    order: 2;
  }

  .fg-topbar-broadcast {
    order: 3;
    flex-basis: min(100%, 220px);
  }

  .fg-topbar > .v-spacer {
    display: none;
  }

  .fg-presentation-layout--video {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(180px, 1fr) minmax(120px, 28%);
  }

  .fg-prompt-canvas {
    padding: 16px;
  }
}

.fg-fill {
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
  width: 100%;
}

/* Side panel — matches the moderated video-call side panel: a distinct surface
   that casts a shadow onto the stage, with a header band above the content. */
.fg-panel {
  position: relative;
  z-index: 1;
  flex: 0 0 360px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: rgb(var(--v-theme-surface));
  box-shadow: -4px 0 20px rgba(0, 0, 0, 0.12);
}

.fg-panel-tabs {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 10px;
  background: rgba(var(--v-theme-on-surface), 0.03);
  border-bottom: 1px solid rgba(var(--v-border-color), 0.12);
}

.fg-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 8px;
  font-size: 0.82rem;
  font-weight: 500;
  color: rgba(var(--v-theme-on-surface), 0.6);
  transition:
    background 0.15s ease,
    color 0.15s ease;
}

.fg-tab:hover {
  background: rgba(var(--v-theme-on-surface), 0.06);
}

.fg-tab--active {
  color: rgb(var(--v-theme-primary));
  background: rgba(var(--v-theme-primary), 0.1);
}

.fg-panel-body {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.fg-panel-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 12px;
}

.fg-panel-count {
  font-size: 0.8rem;
  font-weight: 600;
  margin-bottom: 8px;
  color: rgba(var(--v-theme-on-surface), 0.6);
}

/* Make the reused ObservatorNotes tool read like the FG Discussion panel: it
   ships its own header + footer chrome for the moderated sidebar, which doubles
   up here since the panel tab bar already labels it. Scoped to the Notes tab
   only, so the moderated-test styling is left untouched. */
.fg-notes :deep(.observator-notes-container) {
  border-left: none;
  background: transparent;
}

/* The tab bar already says "Notes" (like Discussion, which has no sub-header). */
.fg-notes :deep(.header) {
  display: none;
}

.fg-notes :deep(.notes-list) {
  padding: 16px !important;
  background: transparent;
}

/* Echo the discussion message bubble: flat, softly tinted, rounded. */
.fg-notes :deep(.note-item) {
  border: none !important;
  border-radius: 12px;
  background: rgba(var(--v-theme-on-surface), 0.04) !important;
  box-shadow: none !important;
}

/* Match the discussion composer: no grey slab, just a divider line on top. */
.fg-notes :deep(.input-area) {
  background: transparent !important;
  border-top: 1px solid rgba(var(--v-border-color), 0.12);
}

/* Control dock (under the stage) */
.fg-controls {
  flex: 0 0 auto;
  display: flex;
  justify-content: center;
  padding: 12px;
}

.fg-control-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: 100%;
  padding: 8px 14px;
  border-radius: 20px;
  background: rgba(var(--v-theme-primary), 0.97);
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.28);
}

.fg-round {
  width: 44px !important;
  height: 44px !important;
  border-radius: 50% !important;
  color: white !important;
  background: rgba(255, 255, 255, 0.12) !important;
  border: 1px solid rgba(255, 255, 255, 0.2) !important;
  transition:
    background 0.15s ease,
    transform 0.1s ease;
}

.fg-participants-button {
  position: relative;
  flex: 0 0 44px;
  min-width: 44px !important;
  max-width: 44px;
  padding: 0 !important;
  aspect-ratio: 1;
}

.fg-participants-count {
  position: absolute;
  top: -5px;
  right: -5px;
  display: grid;
  min-width: 19px;
  height: 19px;
  padding: 0 4px;
  place-items: center;
  border: 2px solid rgb(var(--v-theme-primary));
  border-radius: 999px;
  color: #052b47;
  background: #26c45e;
  font-size: 0.68rem;
  font-weight: 700;
  line-height: 1;
}

.fg-round:hover {
  background: rgba(255, 255, 255, 0.22) !important;
}

.fg-round:active {
  transform: scale(0.94);
}

.fg-round-active {
  background: #1976d2 !important;
  border-color: #1976d2 !important;
}

.fg-round-off {
  background: #f44336 !important;
  border-color: #f44336 !important;
}

.fg-control-divider {
  width: 1px;
  height: 28px;
  background: rgba(255, 255, 255, 0.25);
  margin: 0 2px;
}

.fg-round.v-btn--disabled {
  opacity: 0.4;
}

.fg-pill {
  height: 44px !important;
  border-radius: 22px !important;
  font-weight: 600;
  text-transform: none;
}

.fg-pill-danger {
  background: #f44336 !important;
  color: white !important;
}

.fg-nowrap {
  white-space: nowrap;
}

/* On narrow screens the panel overlays the stage instead of squeezing it. */
@media (max-width: 860px) {
  .fg-panel {
    position: absolute;
    inset: 0;
    width: 100%;
    flex-basis: auto;
    z-index: 20;
  }
}
</style>
