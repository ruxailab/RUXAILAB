<template>
  <div
    v-if="test"
    class="session-backdrop"
    :class="{ 'study-preview-start': preview && start }"
    @focusin.capture="handleLoggingFocusin"
    @input.capture="handleLoggingInput"
    @focusout.capture="handleLoggingFocusout"
  >
    <SessionBackdropMark />

    <div v-if="showStepAnnouncement" class="step-announcement-container">
      <StepAnnouncementOverlay
        ref="stepAnnouncementOverlay"
        :kicker="nextStepAnnouncementKicker"
        :title="nextStepAnnouncementTitle"
      />
    </div>

    <div>
      <IrisTracker
        v-if="
          !preview &&
          hasEyeTracking &&
          globalIndex === (hasEyeTracking ? 5 : 4) &&
          test.testStructure.userTasks[taskIndex]?.hasEye
        "
        :is-running="isTracking"
        :ms-per-capture="300"
        :test-id="testId"
        :task-index="taskIndex"
        @face-data="handleIrisData"
      />
    </div>

    <v-overlay v-model="isLoading" class="d-flex align-center justify-center">
      <div class="text-center">
        <v-progress-circular indeterminate color="#fca326" size="50" />
        <div style="color: white" class="mt-3">
          {{ $t('UserTestView.loading') }}
        </div>
      </div>
    </v-overlay>

    <Snackbar />

    <SubmitDialog
      :model-value="dialog"
      :title="
        $t(
          preview
            ? 'studyPreview.finish'
            : 'HeuristicsTestView.messages.submitTest',
        )
      "
      :message="
        $t(
          preview
            ? 'studyPreview.finishMessage'
            : 'HeuristicsTestView.messages.submitOnce',
        )
      "
      :cancel-label="$t('buttons.cancel')"
      :submit-label="$t(preview ? 'studyPreview.exit' : 'buttons.submit')"
      @cancel="dialog = false"
      @submit="handleSubmit"
    />

    <v-dialog
      :model-value="fromlink && !noExistUser && !logined"
      max-width="400"
      persistent
    >
      <v-card v-if="user" class="rounded-xl pa-6">
        <v-row class="ma-0 pa-0" justify="center">
          <v-avatar color="primary-lighten-4" size="120">
            <v-icon size="80"> mdi-account-circle </v-icon>
          </v-avatar>
        </v-row>
        <v-card-title class="text-center text-h6 font-weight-bold mt-4">
          {{ $t('UserTestView.actions.welcomeBack') }}
        </v-card-title>
        <v-card-text class="text-center text-body-1">
          <p class="font-weight-medium">
            {{ user.email }}
          </p>
        </v-card-text>
        <v-card-actions class="d-flex flex-column pa-0">
          <v-btn
            color="primary"
            block
            variant="flat"
            class="my-2"
            @click="setTest"
          >
            {{
              $t('UserTestView.actions.continueAs', { userEmail: user.email })
            }}
          </v-btn>
          <p class="text-caption mt-2">
            {{ $t('UserTestView.actions.notYou') }}
            <a
              href="#"
              class="text-primary font-weight-medium"
              @click.prevent="signOut"
              >{{ $t('UserTestView.actions.changeAccount') }}</a
            >
          </p>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-container fluid class="session-backdrop-content pa-0">
      <v-row
        v-if="test && start"
        class="start-screen background-img pa-0 ma-0"
        align="center"
      >
        <SessionBackdropMark position="absolute" />
        <v-col md="8" class="ma-5 pa-5">
          <img
            src="../../../assets/logo_full_white.svg"
            alt="RUXAILAB"
            class="mb-10"
            style="max-width: 300px"
          />
          <div class="mb-3">
            <StudyTypeBadges :test="test" color="white" />
          </div>
          <h1 class="text-h2 font-weight-bold text-white">
            {{ test.testTitle }}
          </h1>
          <p class="text-body mb-5 text-white text-justify">
            {{ truncateDescription(test.testDescription) }}
          </p>

          <!-- Anonymous participant identification -->
          <v-alert
            v-if="!user && anonymousUserDocId"
            type="info"
            variant="outlined"
            class="mt-4"
            color="white"
          >
            <div class="text-caption text-white text-uppercase mb-1">
              {{ $t('UserTestView.anonymousParticipant.identifier') }}
            </div>

            <div class="text-h6 font-weight-bold text-white">
              {{ anonymousUserDocId }}
            </div>

            <div class="text-body-2 text-white mt-1">
              {{ $t('UserTestView.anonymousParticipant.saveIdentifier') }}
            </div>

            <v-btn
              variant="outlined"
              color="white"
              size="small"
              class="mt-3"
              prepend-icon="mdi-download"
              @click="handleDownloadAnonymousIdentifier"
            >
              {{ $t('UserTestView.anonymousParticipant.downloadIdentifier') }}
            </v-btn>
          </v-alert>

          <v-btn
            color="white"
            variant="outlined"
            rounded
            class="mt-4"
            :disabled="isStartTestDisabled"
            :loading="!answerLoaded"
            @click="startTest"
          >
            {{ $t('UserTestView.actions.startTest') }}
          </v-btn>

          <!-- Messages when test is disabled -->
          <v-alert
            v-if="testDisabledReason === 'already-completed'"
            type="info"
            variant="outlined"
            class="mt-4"
            color="white"
            style="
              background-color: rgba(255, 255, 255, 0.1);
              border-color: white;
            "
          >
            <template #prepend>
              <v-icon color="white"> mdi-check-circle </v-icon>
            </template>
            <span class="text-white">
              <strong>{{
                $t('UserTestView.alerts.testAlreadyCompleted')
              }}</strong><br />
              {{ $t('UserTestView.alerts.testAlreadyCompletedMessage') }}
            </span>
          </v-alert>

          <v-alert
            v-else-if="testDisabledReason === 'Test has expired'"
            type="warning"
            variant="outlined"
            class="mt-4"
            color="white"
            style="
              background-color: rgba(255, 255, 255, 0.1);
              border-color: white;
            "
          >
            <template #prepend>
              <v-icon color="white"> mdi-clock-alert </v-icon>
            </template>
            <span class="text-white">
              <strong>{{ $t('UserTestView.alerts.testExpired') }}</strong><br />
              {{ $t('UserTestView.alerts.testExpiredMessage') }}
            </span>
          </v-alert>

          <v-alert
            v-else-if="testDisabledReason === 'Test is not active'"
            type="warning"
            variant="outlined"
            class="mt-4"
            color="white"
            style="
              background-color: rgba(255, 255, 255, 0.1);
              border-color: white;
            "
          >
            <template #prepend>
              <v-icon color="white"> mdi-pause-circle </v-icon>
            </template>
            <span class="text-white">
              <strong>{{
                $t('UserTestView.alerts.testNotActive')
              }}</strong><br />
              {{ $t('UserTestView.alerts.testNotActiveMessage') }}
            </span>
          </v-alert>

          <v-alert
            v-else-if="testDisabledReason === 'Test has no tasks configured'"
            type="error"
            variant="outlined"
            class="mt-4"
            color="white"
            style="
              background-color: rgba(255, 255, 255, 0.1);
              border-color: white;
            "
          >
            <template #prepend>
              <v-icon color="white"> mdi-alert-circle </v-icon>
            </template>
            <span class="text-white">
              <strong>{{
                $t('UserTestView.alerts.testConfigError')
              }}</strong><br />
              {{ $t('UserTestView.alerts.testConfigErrorMessage') }}
            </span>
          </v-alert>
        </v-col>
      </v-row>

      <v-row
        v-else
        class="main-test-interface pa-0 ma-0"
        :class="{ 'welcome-main-centered': globalIndex === 0 }"
      >
        <v-col
          ref="rightView"
          class="right-view pa-6"
          :class="{ 'welcome-content-centered': globalIndex === 0 }"
        >
          <v-row v-if="globalIndex >= 1" class="stepper-row sticky-stepper">
            <v-col cols="12">
              <v-stepper
                :model-value="activeMainStep"
                class="main-stepper test-progress-stepper rounded-xl elevation-3"
                :class="{
                  'stepper-animate':
                    globalIndex === 4 &&
                    test?.testStructure?.userTasks?.length > 1,
                }"
                style="visibility: visible"
              >
                <v-stepper-header>
                  <v-stepper-item
                    :value="1"
                    :title="$t('UserTestView.stepper.consent')"
                    :complete="stepperValue >= 1 && !isCurrentMainStep(1)"
                    :icon="isCurrentMainStep(1) ? 'mdi-pencil' : undefined"
                    complete-icon="mdi-check"
                    :class="{ 'stepper-item--current': isCurrentMainStep(1) }"
                  />
                  <v-divider />
                  <template v-if="hasPreTest">
                    <v-stepper-item
                      :value="2"
                      :title="$t('UserTestView.stepper.preTest')"
                      :complete="stepperValue >= 2 && !isCurrentMainStep(2)"
                      :icon="isCurrentMainStep(2) ? 'mdi-pencil' : undefined"
                      complete-icon="mdi-check"
                      :class="{ 'stepper-item--current': isCurrentMainStep(2) }"
                    />
                    <v-divider />
                  </template>

                  <v-stepper-item
                    v-if="hasEyeTracking"
                    :value="calibrationStep"
                    :title="$t('UserTestView.stepper.calibration')"
                    :complete="
                      stepperValue >= (hasPreTest ? 3 : 2) &&
                      !isCurrentMainStep(calibrationStep)
                    "
                    :icon="
                      isCurrentMainStep(calibrationStep)
                        ? 'mdi-pencil'
                        : undefined
                    "
                    complete-icon="mdi-check"
                    :class="{
                      'stepper-item--current':
                        isCurrentMainStep(calibrationStep),
                    }"
                  />
                  <v-divider v-if="hasEyeTracking" />

                  <v-stepper-item
                    :value="tasksStep"
                    :title="$t('UserTestView.stepper.tasks')"
                    :complete="
                      stepperValue >= (hasEyeTracking ? 4 : 3) &&
                      !isCurrentMainStep(tasksStep)
                    "
                    :icon="
                      isCurrentMainStep(tasksStep) ? 'mdi-pencil' : undefined
                    "
                    complete-icon="mdi-check"
                    :class="{
                      'stepper-item--current': isCurrentMainStep(tasksStep),
                    }"
                  />
                  <v-divider />
                  <template v-if="hasPostTest">
                    <v-stepper-item
                      :value="postTestStep"
                      :title="$t('UserTestView.stepper.postTest')"
                      :complete="
                        stepperValue >= (hasEyeTracking ? 5 : 4) &&
                        !isCurrentMainStep(postTestStep)
                      "
                      :icon="
                        isCurrentMainStep(postTestStep)
                          ? 'mdi-pencil'
                          : undefined
                      "
                      complete-icon="mdi-check"
                      :class="{
                        'stepper-item--current':
                          isCurrentMainStep(postTestStep),
                      }"
                    />
                    <v-divider />
                  </template>
                  <v-stepper-item
                    :value="completionStep"
                    :title="$t('UserTestView.stepper.completion')"
                    :complete="
                      stepperValue === (hasEyeTracking ? 6 : 5) &&
                      !isCurrentMainStep(completionStep)
                    "
                    :icon="
                      isCurrentMainStep(completionStep)
                        ? 'mdi-pencil'
                        : undefined
                    "
                    complete-icon="mdi-check"
                    :class="{
                      'stepper-item--current':
                        isCurrentMainStep(completionStep),
                    }"
                  />
                </v-stepper-header>
              </v-stepper>
            </v-col>
          </v-row>
          <!-- Stepper secundario para tareas -->
          <v-row
            v-if="
              globalIndex == (hasEyeTracking ? 5 : 4) &&
              test?.testStructure?.userTasks?.length > 1
            "
            class="task-stepper-row"
            justify="center"
          >
            <v-col cols="12" md="8" lg="6" class="d-flex justify-center">
              <v-stepper
                :model-value="taskIndex + 1"
                class="task-stepper test-progress-stepper rounded-xl elevation-1 w-100"
                style="max-width: 100%"
              >
                <v-stepper-header>
                  <template
                    v-for="(task, idx) in test.testStructure.userTasks"
                    :key="idx"
                  >
                    <v-stepper-item
                      :value="idx + 1"
                      :title="
                        $t('UserTestView.stepper.taskX', { num: idx + 1 })
                      "
                      :complete="taskIndex > idx"
                      :icon="taskIndex === idx ? 'mdi-pencil' : undefined"
                      complete-icon="mdi-check"
                      :class="{
                        'stepper-item--current': taskIndex === idx,
                      }"
                    />
                    <v-divider
                      v-if="idx < test.testStructure.userTasks.length - 1"
                    />
                  </template>
                </v-stepper-header>
              </v-stepper>
            </v-col>
          </v-row>

          <WelcomeStep
            v-if="globalIndex === 0"
            :study="test"
            :stepper-value="stepperValue"
            :has-eye-tracking="hasEyeTracking"
            :has-pre-test="hasPreTest"
            :has-post-test="hasPostTest"
            :welcome-message="test?.testStructure?.welcomeMessage"
            @start="handleWelcomeStart"
          />

          <ConsentStep
            v-if="globalIndex === 1 && taskIndex === 0"
            :test-title="test.testTitle"
            :consent-text="test.testStructure.consent"
            :show-ai-notice="hasAudioRecording"
            :full-name-model="fullName"
            :consent-completed-model="localTestAnswer.consentCompleted"
            @update:full-name-model="(val) => (fullName = val)"
            @update:consent-completed-model="
              (val) => (localTestAnswer.consentCompleted = val)
            "
            @continue="completeStep(taskIndex, 'consent')"
            @decline-consent="handleConsentDecline"
          />

          <PreTestStep
            v-if="globalIndex === 2 && taskIndex === 0"
            ref="preTestStepComponent"
            :preview="preview"
            :test-title="test.testTitle"
            :pre-test="test.testStructure.preTest"
            :pre-test-answer="localTestAnswer.preTestAnswer"
            :pre-test-completed="localTestAnswer.preTestCompleted"
            @update:pre-test-answer="
              (val) => (localTestAnswer.preTestAnswer = val)
            "
            @selection-changed="handleStructuredSelectionChanged"
            @done="handlePreTestDone"
          />

          <EyeTrackingCalibrationStep
            v-if="globalIndex === 3 && hasEyeTracking"
            :calibration-in-progress="calibrationInProgress"
            :calibration-completed="calibrationCompleted"
            @done="goToPreTasksOrTasks"
            @close-calibration="closeCalibration()"
            @open-calibration="openCalibration()"
            @mark-completed="handleCalibrationFinished()"
          />

          <PreTasksStep
            v-if="
              showPreTasksStep &&
              globalIndex === (hasEyeTracking ? 4 : 3) &&
              taskIndex === 0
            "
            :num-tasks="test?.testStructure?.userTasks?.length || 0"
            :has-pre-test="hasPreTest"
            :has-recording="hasRecording"
            :show-mobile-task-instructions="studyAllowsMobileTaskInstructions"
            :mobile-instructions-busy="mobileInstructionsBusy"
            :mobile-instructions-error="mobileInstructionsError"
            :mobile-companion-pairing-path="mobileCompanionPairingPath"
            :mobile-phone-connected="mobilePhoneConnected"
            @start-tasks="handleStartTasks"
          />

          <TaskStep
            v-if="
              globalIndex === (hasEyeTracking ? 5 : 4) &&
              test.testType === STUDY_TYPES.USER &&
              test?.testStructure?.userTasks?.[taskIndex] &&
              localTestAnswer?.tasks?.[taskIndex]
            "
            ref="taskStepComponent"
            :key="preview ? taskIndex : undefined"
            v-model:post-answer="localTestAnswer.tasks[taskIndex].postAnswer"
            v-model:task-answer="localTestAnswer.tasks[taskIndex].taskAnswer"
            v-model:task-observations="
              localTestAnswer.tasks[taskIndex].taskObservations
            "
            :task="test.testStructure.userTasks[taskIndex]"
            :preview="preview"
            :task-index="taskIndex"
            :test-id="testId"
            :user-doc-id="user?.id || anonymousUserDocId"
            :answers-doc-id="test?.answersDocId || ''"
            :sus-answers="localTestAnswer.tasks[taskIndex].susAnswers"
            :nasa-tlx-answers="localTestAnswer.tasks[taskIndex].nasaTlxAnswers"
            :tam-answers="localTestAnswer.tasks[taskIndex].tamAnswers"
            :sart-answers="localTestAnswer.tasks[taskIndex].sartAnswers"
            :submitted="localTestAnswer.submitted"
            :done-task-disabled="doneTaskDisabled"
            :mobile-instructions-eligible="mobileInstructionsEligible"
            :mobile-instructions-enabled="mobileInstructionsEnabled"
            auto-open-task-link
            :resume-at-stage-three="resumeMobileTask"
            :activate-mobile-task="activateCurrentMobileTask"
            :submit-mobile-outcome="submitCurrentMobileOutcome"
            :report-browser-signal-capture="reportBrowserSignalCapture"
            @mobile-outcome-accepted="rememberAcceptedOutcome"
            @recording-result="handleRecordingResult"
            @update:sus-answers="
              (val) => {
                localTestAnswer.tasks[taskIndex].susAnswers = Array.isArray(val)
                  ? [...val]
                  : []
              }
            "
            @update:nasa-tlx-answers="
              (val) => {
                localTestAnswer.tasks[taskIndex].nasaTlxAnswers = { ...val }
              }
            "
            @update:tam-answers="
              (val) => {
                localTestAnswer.tasks[taskIndex].tamAnswers = { ...val }
              }
            "
            @update:sart-answers="
              (val) => {
                localTestAnswer.tasks[taskIndex].sartAnswers = { ...val }
              }
            "
            @done="
              () => {
                handleTaskFinish(true)
                toggleTracking(false)
              }
            "
            @could-not-finish="
              () => {
                handleTaskFinish(false)
                toggleTracking(false)
              }
            "
            @show-loading="isLoading = true"
            @stop-show-loading="isLoading = false"
            @recording-started="isVisualizerVisible = $event"
            @tip-pressed="handleTipPressed"
            @timer-stopped="handleTimerStopped"
            @start-task="
              () => {
                if (test.testStructure.userTasks[taskIndex]?.hasEye) {
                  toggleTracking(true)
                }
              }
            "
            @task-started="handleTaskStarted"
            @structured-response-changed="handleStructuredResponseChanged"
            @structured-slider-focus="
              (event) => handleStructuredSliderEvent('focus', event)
            "
            @structured-slider-start="
              (event) => handleStructuredSliderEvent('start', event)
            "
            @structured-slider-change="
              (event) => handleStructuredSliderEvent('change', event)
            "
            @structured-slider-end="
              (event) => handleStructuredSliderEvent('end', event)
            "
            @structured-slider-blur="
              (event) => handleStructuredSliderEvent('blur', event)
            "
            @task-questionnaire-entered="handleTaskQuestionnaireEntered"
          />

          <PostTestStep
            v-if="
              hasPostTest &&
              globalIndex === (hasEyeTracking ? 6 : 5) &&
              (preview ||
                !localTestAnswer.postTestCompleted ||
                localTestAnswer.submitted)
            "
            ref="postTestStepComponent"
            :preview="preview"
            :test-title="test.testTitle"
            :post-test="test.testStructure.postTest"
            :post-test-answer="localTestAnswer.postTestAnswer"
            :post-test-completed="localTestAnswer.postTestCompleted"
            @update:post-test-answer="
              (val) => (localTestAnswer.postTestAnswer = val)
            "
            @selection-changed="handleStructuredSelectionChanged"
            @done="handlePostTestDone"
          />

          <FinishStep
            v-if="
              globalIndex === (hasEyeTracking ? 7 : 6) &&
              (preview || localTestAnswer.postTestCompleted) &&
              !localTestAnswer.submitted
            "
            :final-message="$t('finishTest.finalMessage')"
            :congratulations="test.testStructure.finalMessage"
            :submit-message="
              $t(
                preview
                  ? 'studyPreview.finishMessage'
                  : 'finishTest.submitMessage',
              )
            "
            :submit-btn="$t(preview ? 'studyPreview.finish' : 'buttons.submit')"
            @submit="dialog = true"
          />
        </v-col>
      </v-row>
    </v-container>
    <StudyPreviewNavigation
      v-if="preview"
      :can-previous="previewStepIndex > 0"
      :can-next="previewStepIndex < previewSteps.length - 1"
      :disabled="!answerLoaded"
      @previous="navigatePreview(-1)"
      @next="navigatePreview(1)"
    />
  </div>
</template>

<script setup>
import StudyTypeBadges from '@/shared/components/StudyTypeBadges.vue'
import SubmitDialog from '@/shared/components/SubmitDialog.vue'
import StudyPreviewNavigation from '@/shared/components/StudyPreviewNavigation.vue'
import {
  ref,
  computed,
  watch,
  onMounted,
  onBeforeUnmount,
  nextTick,
  reactive,
  watchEffect,
} from 'vue'
import { useStore } from 'vuex'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import Snackbar from '@/shared/components/Snackbar'
import { nanoid } from 'nanoid'
import WelcomeStep from '@/ux/UserTest/components/steps/WelcomeStep.vue'
import ConsentStep from '@/shared/components/steps/ConsentStep.vue'
import PreTestStep from '@/shared/components/steps/PreTestStep.vue'
import PreTasksStep from '@/ux/UserTest/components/steps/PreTasksStep.vue'
import TaskStep from '@/ux/UserTest/components/steps/TaskStep.vue'
import PostTestStep from '@/shared/components/steps/PostTestStep.vue'
import FinishStep from '@/shared/components/steps/FinishStep.vue'
import { STUDY_TYPES } from '@/shared/constants/methodDefinitions'
import { ACCESS_LEVEL } from '@/shared/utils/accessLevel'
import UserStudyEvaluatorAnswer from '@/ux/UserTest/models/UserStudyEvaluatorAnswer'
import TaskAnswer from '@/ux/UserTest/models/TaskAnswer'
import EyeTrackingCalibrationStep from '@/ux/UserTest/components/calibration/EyeTrackingCalibrationStep.vue'
import { auth } from '@/app/plugins/firebase'
import IrisTracker from '../components/IrisTracker.vue'
import StepAnnouncementOverlay from '@/shared/components/StepAnnouncementOverlay.vue'
import SessionBackdropMark from '@/shared/components/SessionBackdropMark.vue'
import { useStepAnnouncement } from '@/shared/composables/useStepAnnouncement'
import { MEDIA_FIELD_MAP } from '@/shared/constants/mediasType'
import { calculateProgress } from '../utils/testProgress'
import { accumulateTotalTestTime, hasTestActivity } from '../utils/testDuration'
import { downloadAnonymousParticipantIdentifier } from '@/shared/utils/anonymousParticipantUtils'
import { FirebaseFunctionsController } from '@/app/plugins/firebase/FirebaseFunctionsService'
import { createStudyLoggingRuntime } from '@/shared/services/studyLoggingRuntime'
import { createRecordingOutcomeTracker } from '@/ux/UserTest/utils/recordingOutcome'
import {
  createStructuredActivityHandlers,
  structuredValuesForStage as structuredValuesForStageOf,
  structuredValuesForTask,
} from '@/ux/UserTest/utils/structuredActivity'
import {
  firstOpenTaskIndex,
  taskDestination,
  welcomeStartStage,
} from '@/ux/UserTest/utils/unmoderatedNavigation'
import { useMobileTaskCompanion } from '@/ux/UserTest/composables/useMobileTaskCompanion'
import {
  applyAcceptedOutcome,
  isMobileTaskIndexEligible,
  isReturnToTaskOnlyType,
  mobileTaskId,
} from '@/ux/UserTest/utils/mobileTaskPageState'

const props = defineProps({
  preview: { type: Boolean, default: false },
})

const fullName = ref('')
const logined = ref(null)
// Start stays disabled until the saved answer is known, so a submitted study
// cannot be started again before "already completed" can be shown.
const answerLoaded = ref(false)
const fromlink = ref(null)
const start = ref(true)
const globalIndex = ref(null)
const noExistUser = ref(true)
const taskIndex = ref(0)
const preTestIndex = ref(null)
const items = ref([])
const dialog = ref(false)
const allTasksCompleted = ref(false)
const isLoading = ref(false)
const isVisualizerVisible = ref(false)
const doneTaskDisabled = ref(false)
const anonymousUserDocId = ref(null)
const calibrationPopup = ref(null)
const {
  showStepAnnouncement,
  stepAnnouncementOverlay,
  nextStepAnnouncementTitle,
  nextStepAnnouncementKicker,
  safelyAnnounce: safelyShowNextStepAnnouncement,
} = useStepAnnouncement({
  scroll: true,
  onScroll: () => scrollToTop(),
})

const truncateDescription = (description) => {
  if (!description || description.length <= 150) return description
  return `${description.slice(0, 147)}...`
}

const rightView = ref(null)
const videoRecorder = ref(null)
const taskStepComponent = ref(null)
const preTestStepComponent = ref(null)
const postTestStepComponent = ref(null)
const timerComponent = computed(() => {
  // Get timer ref from TaskStep
  return taskStepComponent.value?.$refs?.timerComponent || null
})

//  Eye tracking web gazer testing

const isTracking = ref(false)
const isRecording = ref(false)
const eyeCalibrationStepDone = ref(false)
const calibrationCompleted = ref(false)
const calibrationInProgress = ref(false)
let calibrationPollTimer = null

//  Eye tracking web gazer testing

const localTestAnswer = reactive(new UserStudyEvaluatorAnswer())
const totalTestTimeStartedAt = ref(null)

const accumulateTestTime = () => {
  totalTestTimeStartedAt.value = accumulateTotalTestTime(
    localTestAnswer,
    totalTestTimeStartedAt.value,
  )
}

const store = useStore()
const router = useRouter()
const { t } = useI18n()
let studyLogging = null

const signOut = async () => {
  await store.dispatch('logout')
  router.push('/signin')
}

// Anonymous participants (links without login) log under their anonymous
// account, the same ID their answers are saved under.
const participantUid = () =>
  user.value?.id ||
  (auth?.currentUser?.isAnonymous ? auth.currentUser.uid : null)

const initializeStudyLogging = () => {
  if (props.preview) return null
  if (studyLogging || !participantUid() || !test.value?.id) return studyLogging
  studyLogging = createStudyLoggingRuntime({
    ownerUid: participantUid(),
    studyId: test.value.id,
    consentRequired: true,
    callFunction: FirebaseFunctionsController.callHttpsCallableFunction,
  })
  if (localTestAnswer.consentCompleted) void studyLogging.resumeAfterConsent()
  return studyLogging
}
const recordingOutcomes = createRecordingOutcomeTracker((details) =>
  initializeStudyLogging()?.recordingOutcome(details),
)
const handleRecordingResult = (details) => {
  if (participantUid() && localTestAnswer.consentCompleted)
    recordingOutcomes.observe(details)
}
const reportBrowserSignalCapture = (details) => {
  if (props.preview) return
  void initializeStudyLogging()?.browserSignalCaptureAttached(details)
}
const handleTaskStarted = (occurredAt) => {
  void initializeStudyLogging()?.taskStarted(taskIndex.value, occurredAt)
}
const handleLoggingFocusin = (event) =>
  initializeStudyLogging()?.editHandlers.focusin(event)
const handleLoggingInput = (event) =>
  initializeStudyLogging()?.editHandlers.input(event)
const handleLoggingFocusout = (event) =>
  initializeStudyLogging()?.editHandlers.focusout(event)

const mediaUrls = computed(() => (props.preview ? {} : store.getters.mediaUrls))
const test = computed(() => store.getters.test)
const testId = computed(() => store.getters.test?.id || null)
const user = computed(() => {
  if (store.getters.user) setExistUser()
  return store.getters.user
})

const currentUserTestAnswer = computed(() =>
  props.preview ? {} : store.getters.currentUserTestAnswer || {},
)

const mobileCompanion = useMobileTaskCompanion({
  getStudyId: () => test.value?.id || null,
  getAnswerId: () => test.value?.answersDocId || null,
  getOwnerUid: () => auth.currentUser?.uid || null,
})
const {
  enabled: mobileInstructionsEnabled,
  busy: mobileInstructionsBusy,
  error: mobileInstructionsError,
  pairingPath: mobileCompanionPairingPath,
  phoneConnected: mobilePhoneConnected,
  lastReturnToTaskAt: mobileReturnToTaskAt,
} = mobileCompanion
const acceptedMobileOutcome = ref(null)
const studyAllowsMobileTaskInstructions = computed(
  () => !props.preview && test.value?.allowMobileTaskInstructions !== false,
)
const mobileInstructionsEligible = computed(() =>
  isMobileTaskIndexEligible(taskIndex.value),
)
const resumeMobileTask = computed(() => {
  if (
    !studyAllowsMobileTaskInstructions.value ||
    !mobileCompanion.enabled.value ||
    !mobileInstructionsEligible.value
  ) {
    return false
  }
  const active = mobileCompanion.companion.value?.activeTask
  if (!active?.attemptId) return false
  return Number(active.taskIndex) === taskIndex.value
})

function rememberAcceptedOutcome(outcome) {
  if (!outcome?.success) return
  acceptedMobileOutcome.value = outcome
  const task = localTestAnswer.tasks?.[outcome.taskIndex]
  if (task) applyAcceptedOutcome(task, outcome)
}

function continueFromPhoneOutcome(outcome) {
  const task = localTestAnswer.tasks?.[taskIndex.value]
  const alreadyAttempted = task?.attempted === true
  const studyTask = test.value?.testStructure?.userTasks?.[taskIndex.value]
  if (isReturnToTaskOnlyType(studyTask?.taskType)) {
    taskStepComponent.value?.returnToTaskFromMobile()
    return
  }
  rememberAcceptedOutcome(outcome)
  if (!alreadyAttempted) {
    taskStepComponent.value?.continueFromAcceptedOutcome(
      outcome.completed === true,
    )
  }
}

function activateCurrentMobileTask() {
  if (!studyAllowsMobileTaskInstructions.value) return null
  const index = taskIndex.value
  const task = test.value?.testStructure?.userTasks?.[index]
  return mobileCompanion.activate({
    taskIndex: index,
    taskId: mobileTaskId(task, index),
    title: typeof task?.taskName === 'string' ? task.taskName : '',
    description:
      typeof task?.taskDescription === 'string' ? task.taskDescription : '',
    taskType: typeof task?.taskType === 'string' ? task.taskType : '',
  })
}

function submitCurrentMobileOutcome(outcome) {
  if (!studyAllowsMobileTaskInstructions.value) {
    return Promise.resolve(null)
  }
  return mobileCompanion.submitOutcome({
    taskIndex: taskIndex.value,
    outcome,
  })
}

const hasEyeTracking = computed(
  () =>
    !props.preview &&
    test.value?.testStructure?.userTasks?.some((task) => task.hasEye),
)
const isOnTaskStage = computed(
  () => globalIndex.value === (hasEyeTracking.value ? 5 : 4),
)

const hasRecording = computed(() =>
  Boolean(
    test.value?.testStructure?.userTasks?.some(
      (task) =>
        task.hasScreenRecord ||
        task.hasCamRecord ||
        task.hasAudioRecord ||
        task.hasEye,
    ),
  ),
)

const hasAudioRecording = computed(() =>
  Boolean(
    test.value?.testStructure?.userTasks?.some((task) => task.hasAudioRecord),
  ),
)

const hasPreTest = computed(() => {
  return (
    test.value?.testStructure?.preTest != null &&
    test.value?.testStructure?.preTest.length > 0
  )
})

const showPreTasksStep = computed(
  () =>
    hasPreTest.value ||
    studyAllowsMobileTaskInstructions.value ||
    hasRecording.value,
)

const isOnPreTasksStage = computed(
  () =>
    showPreTasksStep.value &&
    globalIndex.value === (hasEyeTracking.value ? 4 : 3) &&
    taskIndex.value === 0,
)

const openTaskFlowDestination = async (destination) => {
  if (destination.kind === 'task') {
    await showTaskTitleAnnouncement(destination.taskIndex)
    taskIndex.value = destination.taskIndex
    globalIndex.value = hasEyeTracking.value ? 5 : 4
    return
  }

  const postTasksAnnouncement =
    destination.kind === 'postTest'
      ? getPostTasksAnnouncement()
      : {
          title: t('UserTestView.WelcomeStep.steps.submission'),
          stage: 4,
        }
  await safelyShowNextStepAnnouncement(
    postTasksAnnouncement.title,
    postTasksAnnouncement.stage,
  )
  globalIndex.value = destination.globalIndex
  if (!hasPostTest.value) {
    localTestAnswer.postTestCompleted = true
  }
}

const enterPendingTask = async () => {
  const tasks = Array.isArray(localTestAnswer.tasks)
    ? localTestAnswer.tasks
    : []
  const nextIndex = firstOpenTaskIndex(tasks)
  if (nextIndex >= 0) {
    await openTaskFlowDestination({ kind: 'task', taskIndex: nextIndex })
    return
  }

  await openTaskFlowDestination(
    taskDestination({
      taskIndex: Math.max(tasks.length - 1, 0),
      taskCount: tasks.length,
      hasEyeTracking: hasEyeTracking.value,
      hasPostTest: hasPostTest.value,
      postTestCompleted: localTestAnswer.postTestCompleted,
    }),
  )
}

const goToPreTasksOrTasks = () => {
  if (showPreTasksStep.value) {
    taskIndex.value = 0
    globalIndex.value = hasEyeTracking.value ? 4 : 3
    return
  }
  void enterPendingTask()
}

const previewSteps = computed(() => [
  { start: true, globalIndex: 0 },
  { globalIndex: 0 },
  { globalIndex: 1 },
  ...(hasPreTest.value ? [{ globalIndex: 2 }] : []),
  ...(showPreTasksStep.value ? [{ globalIndex: 3 }] : []),
  ...(test.value?.testStructure?.userTasks || []).map((_, taskIndex) => ({
    globalIndex: 4,
    taskIndex,
  })),
  ...(hasPostTest.value ? [{ globalIndex: 5 }] : []),
  { globalIndex: 6 },
])

const previewStepIndex = computed(() =>
  start.value
    ? 0
    : previewSteps.value.findIndex(
        (step) =>
          !step.start &&
          step.globalIndex === globalIndex.value &&
          (step.taskIndex === undefined || step.taskIndex === taskIndex.value),
      ),
)

const navigatePreview = async (direction) => {
  if (!props.preview || !answerLoaded.value) return
  const questionnaire =
    globalIndex.value === 2
      ? preTestStepComponent.value
      : globalIndex.value === 5
        ? postTestStepComponent.value
        : null
  if (!start.value && questionnaire?.movePreviewQuestion?.(direction)) return
  if (
    !start.value &&
    globalIndex.value === 4 &&
    taskStepComponent.value?.movePreviewStep?.(direction)
  )
    return

  const destination = previewSteps.value[previewStepIndex.value + direction]
  if (!destination) return
  start.value = Boolean(destination.start)
  globalIndex.value = destination.globalIndex
  taskIndex.value = destination.taskIndex ?? 0
  dialog.value = false
  await nextTick()
  if (direction < 0) {
    if (destination.globalIndex === 4)
      taskStepComponent.value?.showLastPreviewStep?.()
    if (destination.globalIndex === 2)
      preTestStepComponent.value?.showLastPreviewQuestion?.()
    if (destination.globalIndex === 5)
      postTestStepComponent.value?.showLastPreviewQuestion?.()
  }
}

const hasPostTest = computed(() => {
  return (
    test.value?.testStructure?.postTest != null &&
    test.value?.testStructure?.postTest.length > 0
  )
})

const {
  seedStructuredScope,
  handleStructuredResponseChanged,
  handleStructuredSelectionChanged,
  handleStructuredSliderEvent,
} = createStructuredActivityHandlers(initializeStudyLogging)
const structuredValuesForStage = (stage) =>
  structuredValuesForStageOf(
    stage,
    test.value?.testStructure?.[stage],
    localTestAnswer[`${stage}Answer`],
  )

const handleTaskQuestionnaireEntered = ({ scopeRef } = {}) => {
  const taskRef = scopeRef || `task:${taskIndex.value}`
  seedStructuredScope(
    taskRef,
    structuredValuesForTask(
      test.value?.testStructure?.userTasks?.[taskIndex.value],
      localTestAnswer.tasks?.[taskIndex.value],
    ),
  )
}

const handlePreTestDone = async () => {
  await initializeStudyLogging()?.checkpointStructuredScope('preTest')
  await completeStep(taskIndex.value, 'preTest')
}

const handlePostTestDone = async () => {
  await initializeStudyLogging()?.checkpointStructuredScope('postTest')
  await completeStep(taskIndex.value, 'postTest')
  taskIndex.value = 3
}

const isUserTestAdmin = computed(() => {
  return test.value.testAdmin.userDocId === user.value?.id
})

const hasTestDashboardAccess = computed(() => {
  if (!user.value) return false
  if (isUserTestAdmin.value) return true
  const coop = test.value?.cooperators?.find(
    (c) => c.userDocId === user.value.id,
  )
  return coop?.accessLevel === ACCESS_LEVEL.EVALUATOR
})

const isStartTestDisabled = computed(() => {
  if (!test.value || !answerLoaded.value) return true

  // Check if testStructure is empty array or doesn't exist
  const hasValidTasks =
    test.value.testStructure &&
    Array.isArray(test.value.testStructure.userTasks) &&
    test.value.testStructure.userTasks.length > 0

  if (!hasValidTasks) return true
  if (props.preview) return false

  // Check if status is different from 'active'
  if (test.value.status !== 'active') return true

  // Check if endDate is lower than current date
  if (test.value.endDate) {
    const currentDate = new Date()
    const endDate = new Date(test.value.endDate)
    if (endDate < currentDate) return true
  }

  // Check if user has already submitted the test
  if (localTestAnswer.submitted) return true

  return false
})

const testDisabledReason = computed(() => {
  if (!test.value) return 'Test not found'

  const hasValidTasks =
    test.value.testStructure &&
    Array.isArray(test.value.testStructure.userTasks) &&
    test.value.testStructure.userTasks.length > 0

  if (!hasValidTasks) return 'Test has no tasks configured'
  if (props.preview) return null

  if (test.value.status !== 'active') return 'Test is not active'

  if (test.value.endDate) {
    const currentDate = new Date()
    const endDate = new Date(test.value.endDate)
    if (endDate < currentDate) return 'Test has expired'
  }

  if (localTestAnswer.submitted) return 'already-completed'

  return null
})

const stepperValue = computed(() => {
  if (globalIndex.value === 0) return -1 // Welcome

  // Consent
  if (globalIndex.value === 1 && taskIndex.value === 0) return 0

  // PreTest
  if (globalIndex.value === 2 && taskIndex.value === 0) return 1

  if (hasEyeTracking.value) {
    // EyeTracking flow
    if (globalIndex.value === 3) return 2 // Calibration
    if (globalIndex.value === 4) return 3 // PreTasks
    if (globalIndex.value === 5) return 3 // Tasks
    if (globalIndex.value === 6) return 4 // PostTest
    if (globalIndex.value === 7) return 5 // PostTest
  } else {
    // Normal flow
    if (globalIndex.value === 3) return 2 // PreTasks
    if (globalIndex.value === 4) return 2 // Tasks
    if (globalIndex.value === 5 && !localTestAnswer.postTestCompleted) return 3 // PostTest
    if (globalIndex.value === 6 && localTestAnswer.postTestCompleted) return 4 // Finish
  }

  return 0
})

const calibrationStep = computed(() => (hasPreTest.value ? 3 : 2))

const tasksStep = computed(() => {
  if (hasPreTest.value) return hasEyeTracking.value ? 4 : 3
  return hasEyeTracking.value ? 3 : 2
})

const postTestStep = computed(() => {
  if (hasPreTest.value) return hasEyeTracking.value ? 5 : 4
  return hasEyeTracking.value ? 4 : 3
})

const completionStep = computed(() => {
  if (hasPostTest.value) {
    if (hasPreTest.value) return hasEyeTracking.value ? 6 : 5
    return hasEyeTracking.value ? 5 : 4
  }
  if (hasPreTest.value) return hasEyeTracking.value ? 5 : 4
  return hasEyeTracking.value ? 4 : 3
})

const activeMainStep = computed(() => {
  if (globalIndex.value <= 1) return 1
  if (globalIndex.value === 2) return 2
  if (hasEyeTracking.value) {
    if (globalIndex.value === 3) return calibrationStep.value
    if (globalIndex.value === 4 || globalIndex.value === 5)
      return tasksStep.value
    if (globalIndex.value === 6)
      return hasPostTest.value ? postTestStep.value : completionStep.value
    return completionStep.value
  }
  if (globalIndex.value === 3 || globalIndex.value === 4) return tasksStep.value
  if (globalIndex.value === 5 && !localTestAnswer.postTestCompleted) {
    return hasPostTest.value ? postTestStep.value : completionStep.value
  }
  return completionStep.value
})

const isCurrentMainStep = (value) => activeMainStep.value === Number(value)

function handleIrisData(data) {
  localTestAnswer.tasks[taskIndex.value].irisTrackingData.push(data)
}

let unsubscribeCalibration = null
let calibrationAuthorization = null

const stopCalibrationListener = () => {
  unsubscribeCalibration?.()
  unsubscribeCalibration = null
}

const handleCalibrationFinished = () => {
  stopCalibrationListener()
  calibrationCompleted.value = true
  stopCalibrationPopupPolling()
  if (calibrationPopup.value && !calibrationPopup.value.closed) {
    try {
      calibrationPopup.value.close()
    } catch {
      // ignore cross-origin error if any
    }
  }
}

const checkCalibrationWindowStatus = () => {
  if (calibrationPopup.value && calibrationPopup.value.closed) {
    handleCalibrationFinished()
  }
}

const handleCalibrationMessage = (event) => {
  const origin = new URL(process.env.VUE_APP_EYE_LAB_FRONTEND_URL).origin
  if (event.origin !== origin || event.source !== calibrationPopup.value) return
  const data = event?.data
  if (!data) return
  if (data.type === 'EYE_LAB_READY' && calibrationAuthorization) {
    calibrationPopup.value.postMessage(
      { type: 'EYE_LAB_AUTHORIZATION', token: calibrationAuthorization },
      origin,
    )
    return
  }
  if (
    data === 'calibration_finished' ||
    data === 'calibration_success' ||
    data?.type === 'CALIBRATION_FINISHED' ||
    data?.type === 'CALIBRATION_SUCCESS' ||
    data?.type === 'CALIBRATION_COMPLETED' ||
    data?.action === 'calibration_finished' ||
    (data?.status === 'success' && data?.calibration)
  ) {
    handleCalibrationFinished()
  }
}

const openCalibration = async () => {
  if (props.preview) {
    handleCalibrationFinished()
    goToPreTasksOrTasks()
    return
  }
  if (!user.value?.id && !anonymousUserDocId.value) {
    initializeAnonymousUser()
  }
  const authId = user.value?.id || anonymousUserDocId.value
  calibrationPopup.value = window.open('about:blank', '_blank')
  try {
    if (!calibrationPopup.value)
      throw new Error('Calibration popup was blocked')
    if (!auth.currentUser || auth.currentUser.uid !== authId) {
      throw new Error('Study participant does not match the authenticated user')
    }
    const result = await FirebaseFunctionsController.callHttpsCallableFunction(
      'createCalibrationGrant',
      { studyId: test.value.id },
    )
    stopCalibrationListener()
    unsubscribeCalibration = await store.dispatch('subscribeToCalibration', {
      authId,
      studyId: test.value.id,
      onCreated: handleCalibrationFinished,
    })
    calibrationInProgress.value = true
    startCalibrationPopupPolling()
    calibrationAuthorization = result.data.token
    const url = new URL(
      '/calibration/camera',
      process.env.VUE_APP_EYE_LAB_FRONTEND_URL,
    )
    url.searchParams.set('auth', authId)
    url.searchParams.set('test', test.value.id)
    calibrationPopup.value.location.href = url.toString()
  } catch (error) {
    console.error('Could not open calibration:', error)
    calibrationPopup.value?.close()
    stopCalibrationListener()
    stopCalibrationPopupPolling()
    store.commit('SET_TOAST', {
      type: 'error',
      message: t('UserTestView.errors.failedToOpenCalibration'),
    })
  }
}

const closeCalibration = () => {
  calibrationInProgress.value = false
  stopCalibrationPopupPolling()
  completeStep(taskIndex.value, 'eyeCalibration')
}

const startCalibrationPopupPolling = () => {
  stopCalibrationPopupPolling()
  window.addEventListener('message', handleCalibrationMessage)
  window.addEventListener('focus', checkCalibrationWindowStatus)
  calibrationPollTimer = setInterval(checkCalibrationWindowStatus, 500)
}

const stopCalibrationPopupPolling = () => {
  if (calibrationPollTimer) {
    clearInterval(calibrationPollTimer)
    calibrationPollTimer = null
  }
  window.removeEventListener('message', handleCalibrationMessage)
  window.removeEventListener('focus', checkCalibrationWindowStatus)
  calibrationAuthorization = null
}

function toggleTracking(value) {
  isTracking.value = value
  isRecording.value = value
}

const handleDownloadAnonymousIdentifier = () => {
  if (!anonymousUserDocId.value) return

  return downloadAnonymousParticipantIdentifier({
    identifier: anonymousUserDocId.value,
    title: `${t('UserTestView.anonymousParticipant.protocol')} - ${test.value.testTitle}`,
    description: t('UserTestView.anonymousParticipant.saveIdentifier'),
    issuedAt: `${t('UserTestView.anonymousParticipant.issuedAt')}: ${new Date().toLocaleString()}`,
  })
}
const savePartialAnswer = async () => {
  if (props.preview) {
    accumulateTestTime()
    calculateProgress(localTestAnswer, test.value?.testStructure)
    return
  }
  attachMediaToTasks(localTestAnswer, mediaUrls.value)
  const recordingsToSave = recordingOutcomes
    .beforeSave()
    .filter(({ taskRef, mediaType }) => {
      const task = localTestAnswer.tasks?.[Number(taskRef.split(':')[1])]
      return Boolean(task?.[MEDIA_FIELD_MAP[mediaType]])
    })
  try {
    accumulateTestTime()
    calculateProgress(localTestAnswer, test.value?.testStructure)
    localTestAnswer.fullName = fullName.value

    if (user.value && user.value?.email) {
      localTestAnswer.userDocId = user.value.id
      localTestAnswer.invited = true
    } else if (!user.value && anonymousUserDocId.value) {
      localTestAnswer.userDocId = anonymousUserDocId.value
    }

    if (!user.value) {
      await store.dispatch('saveTestAnswer', {
        data: localTestAnswer,
        answersDocId: test.value.answersDocId,
        testType: test.value.testType,
      })
    } else {
      const updatedAnswer = UserStudyEvaluatorAnswer.mergeProgress(
        currentUserTestAnswer.value,
        localTestAnswer,
      )

      Object.assign(currentUserTestAnswer.value, updatedAnswer)

      await store.dispatch('saveTestAnswer', {
        data: currentUserTestAnswer.value,
        answersDocId: test.value.answersDocId,
        testType: test.value.testType,
      })
    }
    recordingOutcomes.saved(recordingsToSave)
  } catch (error) {
    // Propagate the error so callers can handle it (e.g., show toasts, prevent navigation).
    throw error
  }
}

const saveAnswer = async () => {
  try {
    attachMediaToTasks(localTestAnswer, mediaUrls.value)
    await savePartialAnswer()
    if (hasTestDashboardAccess.value) {
      router.push(`/userTest/unmoderated/dashboard/${test.value.id}`)
    } else {
      router.push('/admin')
    }
  } catch (error) {
    store.commit('SET_TOAST', {
      type: 'error',
      message: t('UserTestView.errors.failedToSaveAnswer'),
    })
    throw error
  }
}

const submitAnswer = async () => {
  if (props.preview) {
    router.push(`/userTest/unmoderated/manager/${test.value.id}`)
    return
  }
  try {
    isLoading.value = true
    await mobileCompanion.endSession()
    localTestAnswer.submitted = true
    await initializeStudyLogging()?.checkpointStructuredScopes()
    await saveAnswer()
    void initializeStudyLogging()?.submitted()
    store.commit('SET_TOAST', {
      type: 'success',
      message: t('UserTestView.messages.studySubmittedSuccess', {
        studyName: test.value.testTitle,
      }),
    })
  } catch {
    localTestAnswer.submitted = false
    if (totalTestTimeStartedAt.value === null) {
      totalTestTimeStartedAt.value = Date.now()
    }
    store.commit('SET_TOAST', {
      type: 'error',
      message: t('UserTestView.errors.failedToSubmitAnswer'),
    })
  } finally {
    isLoading.value = false
  }
}

const handleConsentDecline = () => {
  // User declined consent, end the test
  store.commit('SET_TOAST', {
    type: 'info',
    message: t('UserTestView.alerts.consentDecline'),
    timeout: 5000,
  })

  // Navigate back to admin or appropriate page
  setTimeout(() => {
    router.push('/admin')
  }, 2000)
}

const handleSubmit = () => {
  dialog.value = false
  submitAnswer()
}

const attachMediaToTasks = (answer, mediaUrls) => {
  if (!answer?.tasks) return

  const taskEntries = Array.isArray(answer.tasks)
    ? answer.tasks.map((task, index) => [index, task])
    : Object.entries(answer.tasks)

  if (!taskEntries.length) return

  for (const [taskIndex, medias] of Object.entries(mediaUrls)) {
    const task = answer.tasks[taskIndex]
    if (!task) continue

    for (const type in medias) {
      if (type === 'sizes') {
        const sizes = medias[type]

        if (sizes.screenRecordURL) {
          task.screenSize = sizes.screenRecordURL
        }
        if (sizes.audioRecordURL) {
          task.audioSize = sizes.audioRecordURL
        }
        if (sizes.webcamRecordURL) {
          task.webcamSize = sizes.webcamRecordURL
        }
        continue
      }
      const field = MEDIA_FIELD_MAP?.[type] || type
      const url = medias[type]
      if (url != null) task[field] = url
    }
  }
}

const startTest = async () => {
  if (!answerLoaded.value || localTestAnswer.submitted) return
  if (!test.value.testStructure || test.value.testStructure.length === 0) {
    store.commit('SET_TOAST', {
      type: 'info',
      message: t('UserTestView.messages.noTasks'),
    })
    router.push(`/missions/${test.value.id}`)
    return
  }

  if (props.preview) {
    start.value = false
    return
  }

  await requestFullscreenIfAvailable()

  // Primero añadimos la clase para la animación de salida
  const startScreen = document.querySelector('.start-screen')
  if (startScreen) {
    startScreen.classList.add('leaving')
  }

  // Esperamos a que termine la animación antes de cambiar el estado
  setTimeout(() => {
    start.value = false
  }, 1000)
}

const persistStepProgress = async () => {
  try {
    await savePartialAnswer()
    return true
  } catch {
    store.commit('SET_TOAST', {
      type: 'error',
      message: t('UserTestView.errors.failedToSaveAnswer'),
    })
    return false
  }
}

const handleWelcomeStart = async () => {
  if (!localTestAnswer.submitted && totalTestTimeStartedAt.value === null) {
    totalTestTimeStartedAt.value = Date.now()
  }
  // A returning participant who already consented is not asked again; the
  // stage numbers match the ones shown when moving on from consent or pre-test.
  const stage = welcomeStartStage({
    answer: localTestAnswer,
    hasPreTest: hasPreTest.value,
    hasEyeTracking: hasEyeTracking.value,
  })
  if (stage === 'preTest') {
    await safelyShowNextStepAnnouncement(t('UserTestView.stepper.preTest'), 2)
    globalIndex.value = 2
    return
  }
  if (stage === 'calibration') {
    await safelyShowNextStepAnnouncement(
      t('UserTestView.stepper.calibration'),
      hasPreTest.value ? 3 : 2,
    )
    globalIndex.value = 3
    return
  }
  if (stage === 'tasks') {
    // Without the pre-tasks step, the task announcement comes from the task flow.
    if (showPreTasksStep.value) {
      await safelyShowNextStepAnnouncement(
        t('UserTestView.stepper.tasks'),
        hasPreTest.value ? 3 : 2,
      )
    }
    goToPreTasksOrTasks()
    return
  }
  await safelyShowNextStepAnnouncement(t('UserTestView.stepper.consent'), 1)
  globalIndex.value = 1
}

const handleStartTasks = async () => {
  await enterPendingTask()
}

const showTaskTitleAnnouncement = async (idx) => {
  const task = test.value?.testStructure?.userTasks?.[idx]
  if (!task) return

  const fallbackTitle = t('UserTestView.stepper.taskX', { num: idx + 1 })
  const announcementTitle = task.taskName || fallbackTitle
  const announcementKicker = fallbackTitle

  await safelyShowNextStepAnnouncement(announcementTitle, 3, announcementKicker)
}

const getPostConsentAnnouncementTitle = () => {
  if (hasPreTest.value) return t('UserTestView.stepper.preTest')
  if (hasEyeTracking.value) return t('UserTestView.stepper.calibration')
  return t('UserTestView.stepper.tasks')
}

const getPostTasksAnnouncement = () => {
  if (hasPostTest.value) {
    return {
      title: t('UserTestView.stepper.postTest'),
      stage: 4,
    }
  }

  return {
    title: t('UserTestView.WelcomeStep.steps.submission'),
    stage: 4,
  }
}

const requestFullscreenIfAvailable = async () => {
  if (document.fullscreenElement) return

  const root = document.documentElement
  try {
    if (root.requestFullscreen) {
      await root.requestFullscreen()
      return
    }

    const legacy =
      root.webkitRequestFullscreen ||
      root.mozRequestFullScreen ||
      root.msRequestFullscreen

    if (legacy) {
      await legacy.call(root)
    }
  } catch {
    // Ignore if blocked by browser/user settings and continue test flow.
  }
}

const callTimerSave = () => {
  if (
    timerComponent.value &&
    typeof timerComponent.value.stopTimer === 'function'
  ) {
    timerComponent.value.stopTimer()
  }
}

function applyMobileOutcomeBeforeSave(finishedTaskIndex) {
  const outcome = acceptedMobileOutcome.value
  if (
    !outcome?.success ||
    Number(outcome.taskIndex) !== finishedTaskIndex ||
    !localTestAnswer.tasks?.[finishedTaskIndex]
  ) {
    return
  }
  applyAcceptedOutcome(localTestAnswer.tasks[finishedTaskIndex], outcome)
}

async function saveFinishedTask(finishedTaskIndex, completed, occurredAt) {
  await completeStep(finishedTaskIndex, 'tasks', completed)
  applyMobileOutcomeBeforeSave(finishedTaskIndex)
  attachMediaToTasks(localTestAnswer, mediaUrls.value)
  if (await persistStepProgress()) {
    acceptedMobileOutcome.value = null
    void initializeStudyLogging()?.taskFinished(finishedTaskIndex, occurredAt)
  }
}

async function handleTaskFinish(userCompleted) {
  const finishedObservedAt = new Date().toISOString()
  const finishedTaskIndex = taskIndex.value
  const outcome = acceptedMobileOutcome.value
  const completed =
    outcome?.success && Number(outcome.taskIndex) === finishedTaskIndex
      ? outcome.completed === true
      : userCompleted
  await initializeStudyLogging()?.checkpointStructuredScope(
    `task:${finishedTaskIndex}`,
  )
  callTimerSave()

  await nextTick()

  if (isLoading.value) {
    const unwatch = watch(
      () => isLoading.value,
      async (val) => {
        if (!val) {
          unwatch()
          await saveFinishedTask(
            finishedTaskIndex,
            completed,
            finishedObservedAt,
          )
        }
      },
    )
  } else {
    await saveFinishedTask(finishedTaskIndex, completed, finishedObservedAt)
  }
}

const handleTimerStopped = (elapsedTime, idx) => {
  // idx is passed from TaskStep, always use it

  if (!localTestAnswer.tasks) {
    return
  }

  if (idx === undefined || idx === null) {
    return
  }

  if (localTestAnswer.tasks[idx]) {
    // Asegurar que el tiempo es un número
    const timeToSave =
      typeof elapsedTime === 'number' ? elapsedTime : parseInt(elapsedTime)
    if (!isNaN(timeToSave)) {
      localTestAnswer.tasks[idx].taskTime = timeToSave
    } else {
      store.commit('SET_TOAST', {
        type: 'error',
        message: t('UserTestView.errors.timerIndexNotFound'),
        timeout: 3000,
      })
    }
  } else {
    store.commit('SET_TOAST', {
      type: 'error',
      message: t('UserTestView.errors.taskNotFound'),
      timeout: 3000,
    })
  }
}
const handleTipPressed = (idx) => {
  if (idx === undefined || idx === null) return
  if (!localTestAnswer.tasks?.[idx]) return

  const current = Number(localTestAnswer.tasks[idx].tipPressCount || 0)
  localTestAnswer.tasks[idx].tipPressCount = current + 1
}

const completeStep = async (id, type, userCompleted = true) => {
  try {
    if (type === 'consent') {
      const consentAcceptedAt = new Date().toISOString()
      localTestAnswer.consentCompleted = true
      await safelyShowNextStepAnnouncement(getPostConsentAnnouncementTitle(), 2)
      if (hasPreTest.value) {
        globalIndex.value = 2 // PreTest
      } else {
        localTestAnswer.preTestCompleted = true
        if (hasEyeTracking.value) {
          globalIndex.value = 3
        } else {
          goToPreTasksOrTasks()
        }
      }
      const consentSaved = await persistStepProgress()
      if (!consentSaved) return
      void initializeStudyLogging()?.consentAccepted(consentAcceptedAt)
    }

    if (type === 'preTest') {
      localTestAnswer.preTestCompleted = true
      await safelyShowNextStepAnnouncement(t('UserTestView.stepper.tasks'), 3)
      // With eye tracking: index 3 = Calibration; without eye tracking: index 3 = PreTasksStep
      globalIndex.value = 3
      await persistStepProgress()
    }

    if (type === 'eyeCalibration') {
      goToPreTasksOrTasks()
      eyeCalibrationStepDone.value = true
    }

    if (type === 'tasks') {
      if (!Array.isArray(localTestAnswer.tasks)) {
        return
      }
      localTestAnswer.tasks[id].completed = userCompleted

      // Mark this task as attempted (whether completed successfully or could not finish)
      localTestAnswer.tasks[id].attempted = true

      // Check if all tasks have been attempted
      let allTasksAttempted = true
      for (let i = 0; i < localTestAnswer.tasks.length; i++) {
        if (!localTestAnswer.tasks[i]?.attempted) {
          allTasksAttempted = false
          break
        }
      }
      allTasksCompleted.value = allTasksAttempted

      const destination = taskDestination({
        taskIndex: id,
        taskCount: localTestAnswer.tasks.length,
        hasEyeTracking: hasEyeTracking.value,
        hasPostTest: hasPostTest.value,
        postTestCompleted: localTestAnswer.postTestCompleted,
      })

      if (destination.kind === 'task') {
        await showTaskTitleAnnouncement(destination.taskIndex)
        taskIndex.value = destination.taskIndex
      } else {
        taskIndex.value = id
        const postTasksAnnouncement =
          destination.kind === 'postTest'
            ? getPostTasksAnnouncement()
            : {
                title: t('UserTestView.WelcomeStep.steps.submission'),
                stage: 4,
              }
        await safelyShowNextStepAnnouncement(
          postTasksAnnouncement.title,
          postTasksAnnouncement.stage,
        )
        globalIndex.value = destination.globalIndex
        if (!hasPostTest.value) {
          localTestAnswer.postTestCompleted = true
        }
        if (!props.preview) void mobileCompanion.completeTaskPhase()
      }
      if (userCompleted) {
        store.commit('SET_TOAST', {
          type: 'success',
          message: t('UserTestView.messages.taskCompletedSuccess', {
            taskName: test.value.testStructure.userTasks[id].taskName,
          }),
          timeout: 3000,
        })
      }
    } // closes if (type === 'tasks')

    if (type === 'postTest') {
      localTestAnswer.postTestCompleted = true
      await safelyShowNextStepAnnouncement(
        t('UserTestView.WelcomeStep.steps.submission'),
        5,
      )
      // items.value[2].icon = 'mdi-check-circle-outline';
      globalIndex.value = hasEyeTracking.value ? 7 : 6 // Finish
      await persistStepProgress()
    }

    calculateProgress(localTestAnswer, test.value?.testStructure)
  } catch {
    store.commit('SET_TOAST', {
      type: 'error',
      message: 'Failed to complete step. Please try again.',
    })
  }
}

const autoComplete = async () => {
  if (
    !localTestAnswer ||
    !items.value ||
    !Array.isArray(items.value) ||
    items.value.length < 3
  )
    return

  // PRE-TEST
  if (items.value[0]?.value && Array.isArray(items.value[0].value)) {
    if (localTestAnswer.consentCompleted && items.value[0].value[0]) {
      items.value[0].value[0].icon = 'mdi-check-circle-outline'
    }
    if (localTestAnswer.preTestCompleted && items.value[0].value[1]) {
      items.value[0].value[1].icon = 'mdi-check-circle-outline'
    }
    if (
      localTestAnswer.preTestCompleted &&
      localTestAnswer.consentCompleted &&
      items.value[0]
    ) {
      items.value[0].icon = 'mdi-check-circle-outline'
    }
  }

  // TASKS
  if (items.value[1]?.value && Array.isArray(items.value[1].value)) {
    allTasksCompleted.value = true
    for (let i = 0; i < items.value[1].value.length; i++) {
      if (
        localTestAnswer.tasks &&
        localTestAnswer.tasks[i]?.attempted &&
        items.value[1].value[i]
      ) {
        items.value[1].value[i].icon = 'mdi-check-bold'
      }
      if (!localTestAnswer.tasks || !localTestAnswer.tasks[i]?.attempted) {
        allTasksCompleted.value = false
      }
    }
    if (allTasksCompleted.value && items.value[1]) {
      items.value[1].icon = 'mdi-check-bold'
    }
  }

  // POST-TEST
  if (items.value[2] && localTestAnswer.postTestCompleted) {
    items.value[2].icon = 'mdi-check-bold'
  }
}

const initializeAnonymousUser = () => {
  if (!user.value && !anonymousUserDocId.value) {
    // Answers must be saved under the anonymous account's ID to be allowed.
    anonymousUserDocId.value = auth?.currentUser?.isAnonymous
      ? auth.currentUser.uid
      : nanoid(16)
  }
}

const setTest = async () => {
  try {
    logined.value = true
    if (!props.preview) await store.dispatch('getCurrentTestAnswerDoc')
    if (!currentUserTestAnswer.value) {
      currentUserTestAnswer.value = new UserStudyEvaluatorAnswer()
    }

    let tasksArray = []
    if (currentUserTestAnswer.value.tasks) {
      if (Array.isArray(currentUserTestAnswer.value.tasks)) {
        tasksArray = currentUserTestAnswer.value.tasks.map(
          (task) => new TaskAnswer(task),
        )
      } else if (typeof currentUserTestAnswer.value.tasks === 'object') {
        tasksArray = Object.values(currentUserTestAnswer.value.tasks).map(
          (task) => new TaskAnswer(task),
        )
      }
    }

    Object.assign(localTestAnswer, {
      consent: currentUserTestAnswer.value.consent || '',
      consentCompleted: currentUserTestAnswer.value.consentCompleted || false,
      preTestCompleted: currentUserTestAnswer.value.preTestCompleted || false,
      preTestAnswer: currentUserTestAnswer.value.preTestAnswer || [],
      tasks: tasksArray,
      postTestCompleted: currentUserTestAnswer.value.postTestCompleted || false,
      postTestAnswer: currentUserTestAnswer.value.postTestAnswer || [],
      submitted: currentUserTestAnswer.value.submitted || false,
      progress: currentUserTestAnswer.value.progress || 0,
      totalTestTimeMs: currentUserTestAnswer.value.totalTestTimeMs || 0,
      fullName: currentUserTestAnswer.value.fullName || '',
    })
    if (hasTestActivity(localTestAnswer)) {
      totalTestTimeStartedAt.value = Date.now()
    }
    fullName.value = localTestAnswer.fullName
    await mappingSteps()
    await autoComplete()
    calculateProgress(localTestAnswer, test.value?.testStructure)
    initializeAnonymousUser()
  } catch {
    store.commit('SET_TOAST', {
      type: 'error',
      message: 'Failed to load test data. Please try again.',
    })
  } finally {
    answerLoaded.value = true
  }
}

const setExistUser = () => {
  noExistUser.value = false
}

const mappingSteps = async () => {
  try {
    items.value = []

    // PreTest
    if (validate(test.value?.testStructure?.preTest)) {
      items.value.push({
        title: 'Pre-test',
        icon: 'mdi-check-bold',
        value: [
          {
            title: 'Consent',
            icon: 'mdi-check-bold',
            id: 0,
          },
          {
            title: 'Form',
            icon: 'mdi-check-bold',
            id: 1,
          },
        ],
        id: 0,
      })
      if (
        !localTestAnswer.preTestAnswer.length &&
        Array.isArray(test.value.testStructure.preTest)
      ) {
        localTestAnswer.preTestAnswer = test.value.testStructure.preTest.map(
          () => ({
            answer: '',
          }),
        )
      }
    }

    // Tasks
    if (validate(test.value?.testStructure?.userTasks)) {
      items.value.push({
        title: 'Tasks',
        icon: 'mdi-check-bold',
        value: test.value.testStructure.userTasks.map((task, index) => ({
          title: task.taskName,
          icon: 'mdi-check-bold',
          id: index,
        })),
        id: 1,
      })
      if (
        !localTestAnswer.tasks.length &&
        Array.isArray(test.value.testStructure.userTasks)
      ) {
        localTestAnswer.tasks = test.value.testStructure.userTasks.map(
          (task, i) => {
            const newTask = new TaskAnswer({
              taskId: task.id || i,
              taskAnswer: '',
              taskObservations: '',
              postAnswer: '',
              taskTime: 0,
              completed: false,
              attempted: false, // Track whether task has been attempted
              tipPressCount: 0,
              susAnswers: [],
              nasaTlxAnswers: {},
              tamAnswers: {},
              sartAnswers: {},
            })
            return newTask
          },
        )
      }
    }

    // PostTest
    if (validate(test.value?.testStructure?.postTest)) {
      items.value.push({
        title: 'Post Test',
        icon: 'mdi-check-bold',
        value: test.value.testStructure.postTest,
        id: 2,
      })
      if (
        !localTestAnswer.postTestAnswer.length &&
        Array.isArray(test.value.testStructure.postTest)
      ) {
        localTestAnswer.postTestAnswer = test.value.testStructure.postTest.map(
          () => ({
            answer: '',
          }),
        )
      }
    }
  } catch {
    store.commit('SET_TOAST', {
      type: 'error',
      message: 'Failed to initialize test data. Please try again.',
    })
  }
}

const validate = (object) => {
  return (
    object !== null &&
    object !== undefined &&
    object !== '' &&
    Array.isArray(object) &&
    object.length > 0
  )
}
watchEffect(() => {
  const index = taskIndex.value

  const taskList = test.value?.testStructure?.userTasks
  const task = Array.isArray(taskList) ? taskList[index] : undefined

  const answers = localTestAnswer?.tasks?.[index]?.susAnswers

  if (task?.taskType === 'sus') {
    const validCount = answers?.filter((v) => typeof v === 'number').length ?? 0
    doneTaskDisabled.value = validCount < 10
  } else {
    doneTaskDisabled.value = false
  }
})

watch(
  () => items.value,
  () => {
    if (items.value.length && globalIndex.value === null) {
      globalIndex.value = items.value[0].id
      if (items.value.find((obj) => obj.id === 0)) {
        preTestIndex.value = items.value[0].value[0].id
      }
    }
  },
  { deep: true },
)

// Scroll to top of the page when step changes
const scrollToTop = () => {
  window.scrollTo({
    top: 0,
    left: 0,
    behavior: 'auto',
  })

  if (rightView.value) {
    rightView.value.scrollTop = 0
  }
}

let activeStructuredScope = null

const structuredScopeForCurrentStage = () => {
  if (globalIndex.value === 2 && taskIndex.value === 0) {
    return 'preTest'
  }

  const taskStage = hasEyeTracking.value ? 5 : 4
  if (
    globalIndex.value === taskStage &&
    test.value?.testStructure?.userTasks?.[taskIndex.value]
  ) {
    return `task:${taskIndex.value}`
  }

  const postTestStage = hasEyeTracking.value ? 6 : 5
  if (hasPostTest.value && globalIndex.value === postTestStage) {
    return 'postTest'
  }

  return null
}

watch(
  () => [globalIndex.value, taskIndex.value],
  () => {
    const nextStructuredScope = structuredScopeForCurrentStage()
    if (
      activeStructuredScope &&
      activeStructuredScope !== nextStructuredScope
    ) {
      void initializeStudyLogging()?.checkpointStructuredScope(
        activeStructuredScope,
      )
    }
    activeStructuredScope = nextStructuredScope

    scrollToTop()

    if (globalIndex.value === 2 && taskIndex.value === 0) {
      seedStructuredScope('preTest', structuredValuesForStage('preTest'))
    }

    if (
      globalIndex.value === (hasEyeTracking.value ? 5 : 4) &&
      test.value?.testStructure?.userTasks?.[taskIndex.value]
    ) {
      seedStructuredScope(
        `task:${taskIndex.value}`,
        structuredValuesForTask(
          test.value.testStructure.userTasks[taskIndex.value],
          localTestAnswer.tasks?.[taskIndex.value],
        ),
      )
    }

    if (
      hasPostTest.value &&
      globalIndex.value === (hasEyeTracking.value ? 6 : 5)
    ) {
      seedStructuredScope('postTest', structuredValuesForStage('postTest'))
    }
  },
)

watch(
  () => user.value,
  async () => {
    if (user.value) {
      noExistUser.value = false
      if (logined.value) {
        await setTest()
      }
    }
  },
)

watch(
  () => [
    studyAllowsMobileTaskInstructions.value,
    isOnPreTasksStage.value,
    isOnTaskStage.value,
    test.value?.id,
    test.value?.answersDocId,
    user.value?.id || anonymousUserDocId.value,
  ],
  async ([allowed, onPreTasks, onTasks, studyId, answerId, ownerId]) => {
    if (
      !allowed ||
      (!onPreTasks && !onTasks) ||
      !studyId ||
      !answerId ||
      !ownerId
    )
      return
    await mobileCompanion.ensureEnabled()
  },
)

watch(
  () => [
    mobileCompanion.companion.value?.lastOutcome?.attemptId,
    mobileCompanion.companion.value?.activeTask?.attemptId,
    taskIndex.value,
    Boolean(taskStepComponent.value),
  ],
  () => {
    const outcome = mobileCompanion.outcomeMatchingActiveTask(taskIndex.value)
    if (!outcome?.success || !taskStepComponent.value) return
    if (acceptedMobileOutcome.value?.attemptId === outcome.attemptId) return
    continueFromPhoneOutcome(outcome)
  },
)

watch(
  () => mobileReturnToTaskAt.value,
  (value) => {
    if (!value) return
    taskStepComponent.value?.returnToTaskFromMobile()
  },
)

onMounted(async () => {
  globalIndex.value = 0
  // validateTest();
  await nextTick()
  await setTest()
  await autoComplete()
  calculateProgress(localTestAnswer, test.value?.testStructure)
  initializeStudyLogging()
})

onBeforeUnmount(() => {
  studyLogging?.destroy()
  stopCalibrationListener()
  stopCalibrationPopupPolling()
  if (
    videoRecorder.value &&
    typeof videoRecorder.value.stopRecording === 'function'
  ) {
    videoRecorder.value.stopRecording()
  }
})
</script>

<style scoped>
.main-test-interface :deep(.v-card--variant-elevated),
.main-test-interface :deep(.v-card--variant-flat) {
  background: rgba(var(--v-theme-surface), 0) !important;
}

.start-screen {
  position: fixed;
  width: 100%;
  height: 100vh;
  overflow: hidden;
  background-size: 200% 200%;
  animation: subtleGradient 20s ease-in-out infinite;
  background-image: linear-gradient(
    160deg,
    #00213f 0%,
    #1a2f4f 35%,
    #303f9f 100%
  );
  transition: opacity 8s cubic-bezier(0.4, 0, 0.2, 1);
}

.start-screen > :not(.session-backdrop-mark) {
  position: relative;
  z-index: 1;
}

.start-screen.leaving,
.start-screen.leaving > *,
.start-screen.leaving::before {
  opacity: 0;
  transition-duration: 1.2s;
}

@keyframes subtleGradient {
  0% {
    background-position: 0% 50%;
  }

  50% {
    background-position: 100% 50%;
  }

  100% {
    background-position: 0% 50%;
  }
}

/* Stepper sticky styles */
.sticky-stepper {
  position: sticky;
  top: 0;
  z-index: 10;
  background: transparent;
}

.main-stepper {
  background: #00213f !important;
  color: #fff !important;
  --v-stepper-header-title-color: #fff !important;
  --v-stepper-item-title-color: #fff !important;
  --v-stepper-item-color: #fff !important;
  transition:
    background 1s cubic-bezier(0.4, 0, 0.2, 1),
    opacity 1s cubic-bezier(0.4, 0, 0.2, 1);
}

.main-stepper.stepper-animate {
  background: #00213f !important;
  opacity: 0.3;
  filter: blur(1px);
}

/* Task stepper background */
.task-stepper {
  background: #00213f !important;
  color: #fff !important;
  --v-stepper-header-title-color: #fff !important;
  --v-stepper-item-title-color: #fff !important;
  --v-stepper-item-color: #fff !important;
}

/* Forzar tamaño grande y negrita en los números del stepper (avatar) y títulos, usando selectores globales */
:deep(.v-stepper-item__avatar) {
  font-size: 1rem !important;
  font-weight: 900 !important;
  width: 1.5rem !important;
  height: 1.5rem !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
}

/* Aumentar el tamaño del icono de check-circle cuando el step está completo */
:deep(.v-stepper-item--complete .v-stepper-item__avatar .v-icon) {
  font-size: 1.25rem !important;
  width: 2.2rem !important;
  height: 2.2rem !important;
}

:deep(.v-stepper-item__title) {
  font-size: 1.1rem !important;
  font-weight: 300 !important;
  line-height: 0.8 !important;
}

.v-stepper-item {
  padding: 1rem;
}

.welcome-main-centered {
  min-height: 100vh;
  align-items: center;
}

.welcome-content-centered {
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.step-announcement-container {
  position: fixed;
  inset: 0;
  z-index: 9999;

  width: 100vw;
  height: 100vh;

  display: flex;
  align-items: center;
  justify-content: center;

  background: #00213f;
}
</style>
