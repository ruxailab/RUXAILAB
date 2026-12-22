<template>
  <v-main class="superadmin-page">
    <Snackbar />

    <v-container fluid class="superadmin-container">
      <v-alert
        v-if="loadError"
        class="mb-6"
        type="error"
        variant="tonal"
        closable
        @click:close="loadError = ''"
      >
        {{ loadError }}
      </v-alert>

      <section
        class="metrics-grid"
        :aria-label="$t('superAdminDashboard.overview')"
      >
        <v-card
          v-for="metric in metrics"
          :key="metric.key"
          class="metric-card"
          variant="flat"
        >
          <div class="metric-card-top">
            <span class="metric-label">{{ metric.label }}</span>
            <span class="metric-icon" :class="`metric-icon--${metric.tone}`">
              <v-icon :icon="metric.icon" size="21" />
            </span>
          </div>
          <div class="metric-value">
            {{ refreshing ? '—' : metric.value }}
          </div>
          <div class="metric-caption">{{ metric.caption }}</div>
        </v-card>
      </section>

      <section
        class="analytics-grid"
        :aria-label="$t('superAdminDashboard.statistics')"
      >
        <v-card class="analytics-card" variant="flat">
          <div class="analytics-heading">
            <div>
              <h2>{{ $t('superAdminDashboard.usersByType') }}</h2>
              <p>{{ $t('superAdminDashboard.userTypesDescription') }}</p>
            </div>
            <v-icon icon="mdi-account-multiple-check-outline" size="22" />
          </div>

          <div class="distribution-list">
            <div
              v-for="role in userRoleDistribution"
              :key="role.key"
              class="distribution-row"
            >
              <div class="distribution-label">
                <span class="distribution-name">{{ role.label }}</span>
                <span class="distribution-total">
                  {{ role.count.toLocaleString() }}
                </span>
              </div>
              <progress
                class="distribution-track"
                :aria-label="role.label"
                :value="role.count"
                :max="users.length || 1"
                :class="`distribution-track--${role.tone}`"
              />
              <span class="distribution-percent"> {{ role.percentage }}% </span>
            </div>
          </div>

          <div class="chart-footnote">
            {{ $t('superAdminDashboard.userTypeBasis') }}
          </div>
        </v-card>

        <v-card class="analytics-card" variant="flat">
          <div class="analytics-heading">
            <div>
              <h2>{{ $t('superAdminDashboard.studyTypes') }}</h2>
              <p>{{ $t('superAdminDashboard.studyTypesDescription') }}</p>
            </div>
            <v-icon icon="mdi-chart-bar" size="22" />
          </div>

          <div v-if="studyTypeDistribution.length" class="method-list">
            <div
              v-for="method in studyTypeDistribution"
              :key="method.key"
              class="method-row"
            >
              <div class="method-label">
                <span class="method-name">
                  <v-icon :icon="method.icon" size="17" />
                  {{ method.label }}
                </span>
                <span class="method-total">
                  {{ method.count.toLocaleString() }}
                  <span>{{ method.percentage }}%</span>
                </span>
              </div>
              <progress
                class="distribution-track"
                :aria-label="method.label"
                :value="method.count"
                :max="tests.length || 1"
                :style="{ '--progress-color': method.color }"
              />
            </div>
          </div>
          <div v-else class="analytics-empty">
            {{ $t('superAdminDashboard.noStudyTypes') }}
          </div>

          <div class="chart-footnote">
            {{ $t('superAdminDashboard.studyTypeBasis') }}
          </div>
        </v-card>
      </section>

      <section
        class="recent-responses"
        :aria-label="$t('superAdminDashboard.recentResponseStudies')"
      >
        <div class="recent-responses-heading">
          <div>
            <h2>
              {{ $t('superAdminDashboard.recentResponseStudies') }}
            </h2>
            <p>
              {{ $t('superAdminDashboard.recentResponseStudiesDescription') }}
            </p>
          </div>
          <v-icon icon="mdi-message-check-outline" size="22" />
        </div>

        <div
          v-if="refreshing && !recentResponseStudies.length"
          class="recent-responses-empty"
        >
          {{ $t('superAdminDashboard.loadingRecentResponses') }}
        </div>
        <div
          v-else-if="recentResponseStudies.length"
          class="recent-responses-list"
        >
          <div
            v-for="study in visibleRecentResponseStudies"
            :key="study.id"
            class="recent-response-item"
            :data-study-id="study.id"
          >
            <div class="recent-response-row">
              <div class="recent-response-study">
                <div class="recent-response-title">
                  <strong>
                    {{
                      study.testTitle || $t('superAdminDashboard.untitledStudy')
                    }}
                  </strong>
                  <StudyTypeBadges
                    :test="study"
                    compact
                    show-type-and-subtype
                  />
                </div>
                <div class="recent-response-metadata">
                  <span class="recent-response-owner">
                    <span class="recent-response-label">
                      {{ $t('pages.listTests.createdBy') }}:
                    </span>
                    {{
                      study.testAdmin?.email ||
                      $t('superAdminDashboard.noOwner')
                    }}
                  </span>
                  <details class="recent-response-details">
                    <summary>
                      {{ $t('superAdminDashboard.showRecentResponseDates') }}
                    </summary>
                    <ol class="recent-response-dates">
                      <li
                        v-for="(timestamp, index) in study.responseTimestamps"
                        :key="index"
                      >
                        {{
                          timestamp === null
                            ? $t('superAdminDashboard.responseDateUnavailable')
                            : formatDateTime(new Date(timestamp))
                        }}
                      </li>
                    </ol>
                  </details>
                </div>
              </div>
              <span class="recent-response-count">
                {{
                  $t('superAdminDashboard.responseCount', {
                    count: study.responseCount,
                  })
                }}
              </span>
              <span class="recent-response-date">
                {{ formatDateTime(study.latestResponseDate) }}
              </span>
              <v-btn
                icon="mdi-arrow-top-right"
                size="small"
                variant="text"
                :aria-label="$t('superAdminDashboard.openStudy')"
                @click="openManager(study)"
              />
            </div>
          </div>
          <v-btn
            v-if="
              visibleRecentResponseStudies.length < recentResponseStudies.length
            "
            class="recent-responses-more"
            variant="text"
            color="primary"
            @click="recentResponseLimit += 5"
          >
            {{
              $t('superAdminDashboard.showMoreStudies', {
                count: Math.min(
                  5,
                  recentResponseStudies.length -
                    visibleRecentResponseStudies.length,
                ),
              })
            }}
          </v-btn>
        </div>
        <div v-else class="recent-responses-empty">
          {{ $t('superAdminDashboard.noRecentResponses') }}
        </div>
      </section>

      <section class="management-section">
        <v-card class="management-card" variant="flat">
          <v-tabs v-model="tab" class="management-tabs" color="primary" grow>
            <v-tab value="users" prepend-icon="mdi-account-group-outline">
              {{ $t('titles.users') }}
              <span class="tab-count">{{ users.length }}</span>
            </v-tab>
            <v-tab value="studies" prepend-icon="mdi-flask-outline">
              {{ $t('titles.studies') }}
              <span class="tab-count">{{ tests.length }}</span>
            </v-tab>
          </v-tabs>
          <v-divider />

          <v-window v-model="tab">
            <v-window-item value="users">
              <div class="table-toolbar user-toolbar">
                <v-text-field
                  v-model="search"
                  class="search-field"
                  variant="outlined"
                  density="comfortable"
                  prepend-inner-icon="mdi-magnify"
                  :label="$t('superAdminDashboard.searchUsers')"
                  hide-details
                  clearable
                />
                <v-btn
                  class="toolbar-refresh"
                  variant="outlined"
                  prepend-icon="mdi-refresh"
                  :loading="refreshing"
                  :disabled="refreshing"
                  @click="loadDashboard"
                >
                  {{ $t('superAdminDashboard.refresh') }}
                </v-btn>
              </div>
              <v-data-table
                :headers="usersHeaders"
                :items="filteredUsers"
                :loading="refreshing || loading"
                :items-per-page="8"
                :items-per-page-options="[8, 15, 30]"
                class="platform-table"
                hover
                @click:row="(_, { item }) => openUserDetails(item)"
              >
                <template #[`item.username`]="{ item }">
                  <button
                    class="person-cell user-detail-link"
                    type="button"
                    @click.stop="openUserDetails(item)"
                  >
                    <v-avatar size="34" color="primary" variant="tonal">
                      <span class="person-initials">
                        {{ initials(item.username || item.email) }}
                      </span>
                    </v-avatar>
                    <div class="person-copy">
                      <span class="person-name">{{ item.username }}</span>
                      <span class="person-email">{{ item.email || '—' }}</span>
                    </div>
                  </button>
                </template>

                <template #[`item.studiesCount`]="{ item }">
                  <span class="table-number">{{ item.studiesCount }}</span>
                </template>

                <template #[`item.mediaSize`]="{ item }">
                  <span class="storage-value">
                    <v-icon icon="mdi-database-outline" size="15" />
                    {{ item.mediaSize }}
                  </span>
                </template>

                <template #[`item.accessLevel`]="{ item }">
                  <v-chip
                    :color="getAccessLevelColor(item.accessLevel)"
                    size="small"
                    variant="tonal"
                    label
                  >
                    <v-icon
                      :icon="
                        Number(item.accessLevel) === 0
                          ? 'mdi-shield-crown-outline'
                          : 'mdi-account-outline'
                      "
                      start
                      size="15"
                    />
                    {{ level(item.accessLevel) }}
                  </v-chip>
                </template>

                <template #[`item.actions`]="{ item }">
                  <div class="row-actions">
                    <v-tooltip
                      location="top"
                      :text="$t('superAdminDashboard.viewRawData')"
                    >
                      <template #activator="{ props: tooltipProps }">
                        <v-btn
                          v-bind="tooltipProps"
                          icon="mdi-code-json"
                          size="small"
                          variant="text"
                          :aria-label="$t('superAdminDashboard.viewRawData')"
                          @click.stop="openRawData('users', item.id)"
                        />
                      </template>
                    </v-tooltip>
                    <v-tooltip
                      location="top"
                      :text="$t('superAdminDashboard.editUser')"
                    >
                      <template #activator="{ props: tooltipProps }">
                        <v-btn
                          v-bind="tooltipProps"
                          icon="mdi-pencil-outline"
                          size="small"
                          variant="text"
                          :aria-label="$t('superAdminDashboard.editUser')"
                          @click.stop="editUser(item)"
                        />
                      </template>
                    </v-tooltip>
                    <v-tooltip
                      location="top"
                      :text="$t('superAdminDashboard.deleteUser')"
                    >
                      <template #activator="{ props: tooltipProps }">
                        <v-btn
                          v-bind="tooltipProps"
                          icon="mdi-trash-can-outline"
                          size="small"
                          variant="text"
                          color="error"
                          :aria-label="$t('superAdminDashboard.deleteUser')"
                          @click.stop="confirmDelete(item)"
                        />
                      </template>
                    </v-tooltip>
                  </div>
                </template>

                <template #no-data>
                  <div class="empty-state">
                    <v-icon icon="mdi-account-search-outline" size="34" />
                    <span>{{ $t('superAdminDashboard.noUsers') }}</span>
                  </div>
                </template>
                <template #no-results>
                  <div class="empty-state">
                    <v-icon icon="mdi-magnify-close" size="34" />
                    <span>{{ $t('superAdminDashboard.noResults') }}</span>
                  </div>
                </template>
              </v-data-table>
            </v-window-item>

            <v-window-item value="studies">
              <div class="table-toolbar study-toolbar">
                <v-text-field
                  v-model="search"
                  class="search-field study-search-field"
                  variant="outlined"
                  density="comfortable"
                  prepend-inner-icon="mdi-magnify"
                  :label="$t('superAdminDashboard.searchStudies')"
                  hide-details
                  clearable
                />
                <v-select
                  v-model="studyMethodFilter"
                  class="study-filter-field"
                  :items="studyMethodFilterItems"
                  :label="$t('superAdminDashboard.filterMethod')"
                  variant="outlined"
                  density="comfortable"
                  hide-details
                />
                <v-select
                  v-model="studyStatusFilter"
                  class="study-filter-field"
                  :items="studyStatusFilterItems"
                  :label="$t('superAdminDashboard.filterStatus')"
                  variant="outlined"
                  density="comfortable"
                  hide-details
                />
                <v-select
                  v-model="studyResponseFilter"
                  class="study-filter-field"
                  :items="studyResponseFilterItems"
                  :label="$t('superAdminDashboard.filterLastResponse')"
                  :disabled="refreshing || !responseSummaries"
                  variant="outlined"
                  density="comfortable"
                  hide-details
                />
                <div class="study-results-count">
                  <strong>{{ filteredStudies.length }}</strong>
                  <span>{{ $t('superAdminDashboard.studiesShown') }}</span>
                </div>
                <v-btn
                  class="toolbar-refresh"
                  variant="outlined"
                  prepend-icon="mdi-refresh"
                  :loading="refreshing"
                  :disabled="refreshing"
                  @click="loadDashboard"
                >
                  {{ $t('superAdminDashboard.refresh') }}
                </v-btn>
              </div>
              <v-data-table
                v-model:sort-by="studySortBy"
                :headers="testsHeaders"
                :items="filteredStudies"
                :loading="refreshing || loading"
                :items-per-page="8"
                :items-per-page-options="[8, 15, 30]"
                class="platform-table"
                hover
              >
                <template #[`item.testTitle`]="{ item }">
                  <div class="study-title-cell">
                    <span class="study-title-mark">
                      <v-icon
                        :icon="
                          getMethodDefinition(item.testType, item.subType)
                            ?.icon || 'mdi-flask-outline'
                        "
                        size="18"
                      />
                    </span>
                    <span class="study-title">{{ item.testTitle || '—' }}</span>
                  </div>
                </template>

                <template #[`item.testAdmin.email`]="{ item }">
                  <span class="owner-value">
                    {{ item.testAdmin?.email || '—' }}
                  </span>
                </template>

                <template #[`item.lastActivityTimestamp`]="{ item }">
                  <span class="date-value">{{
                    formatDateTime(item.lastActivityDate)
                  }}</span>
                </template>

                <template #[`item.lastResponseTimestamp`]="{ item }">
                  <span class="date-value">
                    {{ formatDateTime(item.lastResponseDate) }}
                  </span>
                </template>

                <template #[`item.method`]="{ item }">
                  <span>{{ getStudyMethodLabel(item) }}</span>
                </template>

                <template #[`item.status`]="{ item }">
                  <v-chip
                    size="small"
                    variant="tonal"
                    :color="getStudyStatusColor(item.status)"
                  >
                    {{ formatStudyStatus(item.status) }}
                  </v-chip>
                </template>

                <template #[`item.studyDetails`]="{ item }">
                  <span class="table-number">
                    {{ studyDetailsCache[item.id]?.participants.length ?? '—' }}
                    /
                    {{
                      item.responseCount ??
                      studyDetailsCache[item.id]?.responseCount ??
                      '—'
                    }}
                  </span>
                </template>

                <template #[`item.actions`]="{ item }">
                  <div class="row-actions">
                    <v-tooltip
                      location="top"
                      :text="$t('superAdminDashboard.viewAnswersDocument')"
                    >
                      <template #activator="{ props: tooltipProps }">
                        <span
                          v-bind="tooltipProps"
                          class="row-action-tooltip-target"
                        >
                          <v-btn
                            icon="mdi-text-box-search-outline"
                            size="small"
                            variant="text"
                            :disabled="!item.answersDocId"
                            :aria-label="
                              $t('superAdminDashboard.viewAnswersDocument')
                            "
                            @click.stop="
                              openRawData('answers', item.answersDocId)
                            "
                          />
                        </span>
                      </template>
                    </v-tooltip>
                    <v-tooltip
                      location="top"
                      :text="$t('superAdminDashboard.viewRawData')"
                    >
                      <template #activator="{ props: tooltipProps }">
                        <v-btn
                          v-bind="tooltipProps"
                          icon="mdi-code-json"
                          size="small"
                          variant="text"
                          :aria-label="$t('superAdminDashboard.viewRawData')"
                          @click="openRawData('tests', item.id)"
                        />
                      </template>
                    </v-tooltip>
                    <v-tooltip
                      location="top"
                      :text="$t('superAdminDashboard.studyDetails')"
                    >
                      <template #activator="{ props: tooltipProps }">
                        <v-btn
                          v-bind="tooltipProps"
                          icon="mdi-information-outline"
                          size="small"
                          variant="text"
                          :aria-label="$t('superAdminDashboard.studyDetails')"
                          @click="openStudyDetails(item)"
                        />
                      </template>
                    </v-tooltip>
                    <v-tooltip
                      location="top"
                      :text="$t('superAdminDashboard.viewResponseDates')"
                    >
                      <template #activator="{ props: tooltipProps }">
                        <span
                          v-bind="tooltipProps"
                          class="row-action-tooltip-target"
                        >
                          <v-btn
                            icon="mdi-calendar-clock"
                            size="small"
                            variant="text"
                            :disabled="!item.responseCount"
                            :aria-label="
                              $t('superAdminDashboard.viewResponseDates')
                            "
                            @click="openResponseDates(item)"
                          />
                        </span>
                      </template>
                    </v-tooltip>
                    <v-tooltip
                      location="top"
                      :text="$t('superAdminDashboard.openStudy')"
                    >
                      <template #activator="{ props: tooltipProps }">
                        <v-btn
                          v-bind="tooltipProps"
                          icon="mdi-arrow-top-right"
                          size="small"
                          variant="text"
                          :aria-label="$t('superAdminDashboard.openStudy')"
                          @click="openManager(item)"
                        />
                      </template>
                    </v-tooltip>
                    <DeleteStudyButton :study="item" @deleted="loadDashboard" />
                  </div>
                </template>

                <template #no-data>
                  <div class="empty-state">
                    <v-icon icon="mdi-flask-empty-outline" size="34" />
                    <span>{{ $t('superAdminDashboard.noStudies') }}</span>
                  </div>
                </template>
                <template #no-results>
                  <div class="empty-state">
                    <v-icon icon="mdi-magnify-close" size="34" />
                    <span>{{ $t('superAdminDashboard.noResults') }}</span>
                  </div>
                </template>
              </v-data-table>
            </v-window-item>
          </v-window>
        </v-card>
      </section>
    </v-container>

    <v-dialog v-model="responseDatesDialog" max-width="600">
      <v-card v-if="responseDatesStudy" class="action-dialog">
        <div class="dialog-heading">
          <span class="dialog-icon">
            <v-icon icon="mdi-calendar-clock" />
          </span>
          <div>
            <h3>{{ $t('superAdminDashboard.viewResponseDates') }}</h3>
            <p>
              {{
                responseDatesStudy.testTitle ||
                $t('superAdminDashboard.untitledStudy')
              }}
            </p>
          </div>
        </div>
        <v-card-text>
          <ol class="response-dates-list">
            <li
              v-for="(
                timestamp, index
              ) in responseDatesStudy.responseTimestamps"
              :key="index"
            >
              {{
                timestamp === null
                  ? $t('superAdminDashboard.responseDateUnavailable')
                  : formatDateTime(new Date(timestamp))
              }}
            </li>
          </ol>
        </v-card-text>
        <v-card-actions class="dialog-actions">
          <v-spacer />
          <v-btn variant="text" @click="responseDatesDialog = false">
            {{ $t('common.close') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="rawDataDialog" max-width="800">
      <v-card class="action-dialog">
        <div class="dialog-heading">
          <div>
            <h3>{{ $t('superAdminDashboard.rawData') }}</h3>
            <p>{{ rawDataPath }}</p>
          </div>
        </div>
        <v-card-text>
          <RawDataPanel v-if="rawDataDialog" :path="rawDataPath" />
        </v-card-text>
        <v-card-actions class="dialog-actions">
          <v-spacer />
          <v-btn variant="text" @click="rawDataDialog = false">
            {{ $t('common.close') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="studyDetailsDialog" max-width="760">
      <v-card class="action-dialog">
        <div class="dialog-heading">
          <span class="dialog-icon">
            <v-icon icon="mdi-flask-outline" />
          </span>
          <div>
            <h3>
              {{
                selectedStudy?.testTitle ||
                $t('superAdminDashboard.untitledStudy')
              }}
            </h3>
            <p>
              {{ getStudyMethodLabel(selectedStudy) }}
              <span aria-hidden="true">·</span>
              {{ formatStudyStatus(selectedStudy?.status) }}
            </p>
          </div>
        </div>

        <v-card-text>
          <v-alert
            v-if="studyDetailsError"
            type="error"
            variant="tonal"
            class="mb-4"
          >
            {{ studyDetailsError }}
          </v-alert>
          <div v-else-if="studyDetailsLoading" class="details-loading">
            <v-progress-circular indeterminate color="primary" />
          </div>
          <template v-else-if="studyDetails">
            <div class="study-detail-metrics">
              <div>
                <span>{{ $t('superAdminDashboard.participants') }}</span>
                <strong>{{ studyDetails.participants.length }}</strong>
                <small>
                  {{
                    $t('superAdminDashboard.acceptedParticipants', {
                      count: acceptedParticipantsCount,
                    })
                  }}
                </small>
              </div>
              <div>
                <span>{{ $t('superAdminDashboard.responses') }}</span>
                <strong>{{ studyDetails.responseCount }}</strong>
                <small>
                  {{
                    studyDetails.answerDocumentExists
                      ? $t('superAdminDashboard.answerDocumentExists')
                      : $t('superAdminDashboard.noAnswerDocument')
                  }}
                </small>
              </div>
              <div>
                <span>{{ $t('superAdminDashboard.owner') }}</span>
                <strong class="detail-owner">
                  {{ selectedStudy?.testAdmin?.email || '—' }}
                </strong>
                <small
                  >{{ $t('superAdminDashboard.created') }}
                  {{ formatDate(selectedStudy?.creationDate) }}</small
                >
              </div>
            </div>

            <h4 class="participant-list-heading">
              {{ $t('superAdminDashboard.participantList') }}
            </h4>
            <div
              v-if="studyDetails.participants.length"
              class="participant-list"
            >
              <div
                v-for="(participant, index) in studyDetails.participants"
                :key="participant.userDocId || participant.email || index"
                class="participant-row"
              >
                <span>{{
                  participant.email || participant.userDocId || '—'
                }}</span>
                <v-chip size="x-small" variant="tonal">
                  {{ formatParticipantStatus(participant) }}
                </v-chip>
              </div>
            </div>
            <div v-else class="analytics-empty">
              {{ $t('superAdminDashboard.noParticipants') }}
            </div>
          </template>
        </v-card-text>

        <v-card-actions class="dialog-actions">
          <v-spacer />
          <v-btn variant="text" @click="studyDetailsDialog = false">
            {{ $t('common.close') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="dialog" max-width="480">
      <v-card class="action-dialog">
        <div class="dialog-heading">
          <span class="dialog-icon">
            <v-icon icon="mdi-account-cog-outline" />
          </span>
          <div>
            <h3>{{ $t('superAdminDashboard.editUser') }}</h3>
            <p>{{ editedUser.email }}</p>
          </div>
        </div>
        <v-card-text class="pt-2">
          <v-text-field
            :label="$t('common.id')"
            :model-value="editedUser.id"
            variant="outlined"
            disabled
          />
          <v-select
            v-model="editedUser.accessLevel"
            :label="$t('titles.accessLevel')"
            :items="accessLevels"
            item-value="level"
            item-title="title"
            variant="outlined"
          />
        </v-card-text>
        <v-card-actions class="dialog-actions">
          <v-spacer />
          <v-btn variant="text" @click="close">
            {{ $t('common.cancel') }}
          </v-btn>
          <v-btn color="primary" variant="flat" @click="save(editedUser)">
            {{ $t('common.save') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="dialogDel" max-width="460">
      <v-card class="action-dialog">
        <div class="dialog-heading">
          <span class="dialog-icon dialog-icon--danger">
            <v-icon icon="mdi-account-remove-outline" />
          </span>
          <div>
            <h3>{{ $t('superAdminDashboard.deleteUser') }}</h3>
            <p>{{ userClicked?.email }}</p>
          </div>
        </div>
        <v-card-text>{{ dialogText }}</v-card-text>
        <v-card-actions class="dialog-actions">
          <v-spacer />
          <v-btn variant="text" @click="closeDelete">
            {{ $t('buttons.cancel') }}
          </v-btn>
          <v-btn color="error" variant="flat" @click="deleteUser(userClicked)">
            {{ $t('buttons.delete') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-main>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useStore } from 'vuex'
import { useRouter } from 'vue-router'
import Snackbar from '@/shared/components/Snackbar'
import StudyTypeBadges from '@/shared/components/StudyTypeBadges.vue'
import { useI18n } from 'vue-i18n'
import { matchesSearch } from '@/shared/utils/searchUtils'
import RawDataPanel from './RawDataPanel.vue'
import DeleteStudyButton from './DeleteStudyButton.vue'
import {
  getMethodDefinition,
  getMethodManagerView,
  normalizeStudyType,
} from '@/shared/constants/methodDefinitions'

const { t, locale } = useI18n()
const store = useStore()
const router = useRouter()

const dialog = ref(false)
const dialogDel = ref(false)
const studyDetailsDialog = ref(false)
const responseDatesDialog = ref(false)
const responseDatesStudy = ref(null)
const rawDataDialog = ref(false)
const rawDataPath = ref('')
const userClicked = ref(null)
const search = ref('')
const studyMethodFilter = ref('all')
const studyStatusFilter = ref('all')
const studyResponseFilter = ref('all')
const studySortBy = ref([{ key: 'lastActivityTimestamp', order: 'desc' }])
const editedIndex = ref(-1)
const editedUser = ref({ uid: '', email: '', accessLevel: 1 })
const defaultUser = { uid: '', email: '', accessLevel: 1 }
const selectedStudy = ref(null)
const studyDetails = ref(null)
const studyDetailsCache = ref({})
const recentResponseStudies = ref([])
const responseSummaries = ref(null)
const recentResponseLimit = ref(5)
const visibleRecentResponseStudies = computed(() =>
  recentResponseStudies.value.slice(0, recentResponseLimit.value),
)
const studyDetailsLoading = ref(false)
const studyDetailsError = ref('')
let studyDetailsRequestId = 0
const tab = ref('users')
const refreshing = ref(false)
const loadError = ref('')

const users = computed(() => store.getters.users ?? [])
const tests = computed(() => store.getters.tests ?? [])
const loading = computed(() => store.getters.loading)
const acceptedParticipantsCount = computed(
  () =>
    studyDetails.value?.participants.filter(
      (participant) =>
        participant.acceptedDate ||
        normalizeStatus(participant.status) === 'accepted',
    ).length || 0,
)

const totalStorageMB = computed(() =>
  users.value.reduce(
    (total, user) => total + Math.max(0, Number(user.storageUsageMB) || 0),
    0,
  ),
)
const activeStudyCount = computed(
  () => tests.value.filter((study) => isActiveStudy(study.status)).length,
)

const userRoleDistribution = computed(() => {
  const roleDefinitions = [
    {
      key: 'type-1',
      accessLevel: 1,
      label: t('superAdminDashboard.type1'),
      tone: 'violet',
    },
    {
      key: 'type-0',
      accessLevel: 0,
      label: t('superAdminDashboard.type0'),
      tone: 'teal',
    },
    {
      key: 'other',
      accessLevel: null,
      label: t('superAdminDashboard.otherTypes'),
      tone: 'amber',
    },
  ]

  const roleCounts = users.value.reduce(
    (counts, user) => {
      const level = getUserAccessLevel(user.accessLevel)
      if ([0, 1].includes(level)) counts[level] += 1
      else counts.other += 1
      return counts
    },
    { 0: 0, 1: 0, other: 0 },
  )

  return roleDefinitions
    .map((role) => {
      const count =
        role.accessLevel === null
          ? roleCounts.other
          : roleCounts[role.accessLevel]
      return {
        ...role,
        count,
        percentage: users.value.length
          ? Math.round((count / users.value.length) * 100)
          : 0,
      }
    })
    .filter((role) => role.accessLevel !== null || role.count > 0)
})

const studyTypeDistribution = computed(() => {
  const methods = new Map()

  tests.value.forEach((study) => {
    const type = normalizeStudyType(study.testType)
    const subtype = String(study.subType || '').toUpperCase()
    const definition = getMethodDefinition(type, subtype)
    const key = definition?.id || `${type || 'UNKNOWN'}|${subtype}`
    const existing = methods.get(key)

    if (existing) {
      existing.count += 1
      return
    }

    methods.set(key, {
      key,
      label:
        locale.value === 'es'
          ? definition?.name ||
            type ||
            t('superAdminDashboard.unknownStudyType')
          : definition?.nameEn ||
            type ||
            t('superAdminDashboard.unknownStudyType'),
      icon: definition?.icon || 'mdi-flask-outline',
      color: definition?.color || '#8279b8',
      count: 1,
    })
  })

  return [...methods.values()]
    .map((method) => ({
      ...method,
      percentage: tests.value.length
        ? Math.round((method.count / tests.value.length) * 100)
        : 0,
    }))
    .sort((a, b) => b.count - a.count)
})

function getStudyMethodKey(study) {
  const type = normalizeStudyType(study?.testType)
  const subtype = String(study?.subType || '').toUpperCase()
  const definition = getMethodDefinition(type, subtype)
  return definition?.id || `${type || 'UNKNOWN'}|${subtype}`
}

function getStudyMethodLabel(study) {
  if (!study) return ''
  const definition = getMethodDefinition(study.testType, study.subType)
  return locale.value === 'es'
    ? definition?.name ||
        normalizeStudyType(study.testType) ||
        t('superAdminDashboard.unknownStudyType')
    : definition?.nameEn ||
        normalizeStudyType(study.testType) ||
        t('superAdminDashboard.unknownStudyType')
}

const studyMethodFilterItems = computed(() => [
  { title: t('superAdminDashboard.allMethods'), value: 'all' },
  ...studyTypeDistribution.value.map(({ key, label }) => ({
    title: label,
    value: key,
  })),
])

const studyStatusFilterItems = computed(() => {
  const statuses = [
    ...new Set(
      tests.value.map((study) => normalizeStatus(study.status) || 'unknown'),
    ),
  ]
  return [
    { title: t('superAdminDashboard.allStatuses'), value: 'all' },
    ...statuses.map((status) => ({
      title:
        status === 'unknown'
          ? t('superAdminDashboard.unknownStudyStatus')
          : formatStudyStatus(status),
      value: status,
    })),
  ]
})

const studyResponseFilterItems = computed(() => [
  { title: t('superAdminDashboard.allResponseDates'), value: 'all' },
  ...[7, 30, 90].map((days) => ({
    title: t('superAdminDashboard.lastDays', { days }),
    value: days,
  })),
])

const filteredStudies = computed(() => {
  const searchTerm = String(search.value || '')
    .trim()
    .toLocaleLowerCase(locale.value)

  const now = Date.now()
  return tests.value
    .map((study) => {
      const summary = responseSummaries.value?.get(study.id)
      const responseTimestamp = summary?.latestResponseTimestamp ?? null
      const activityDate = getStudyActivityDate(study)
      return {
        ...study,
        responseCount: summary?.responseCount ?? null,
        responseTimestamps: summary?.responseTimestamps ?? [],
        lastResponseDate:
          responseTimestamp === null ? null : new Date(responseTimestamp),
        lastResponseTimestamp: responseTimestamp ?? 0,
        lastActivityDate: activityDate,
        lastActivityTimestamp: activityDate?.getTime() ?? 0,
      }
    })
    .filter((study) => {
      const matchesMethod =
        studyMethodFilter.value === 'all' ||
        getStudyMethodKey(study) === studyMethodFilter.value
      const matchesStatus =
        studyStatusFilter.value === 'all' ||
        (normalizeStatus(study.status) || 'unknown') === studyStatusFilter.value
      const matchesResponse =
        studyResponseFilter.value === 'all' ||
        (study.lastResponseTimestamp > 0 &&
          study.lastResponseTimestamp <= now &&
          study.lastResponseTimestamp >=
            now - studyResponseFilter.value * 24 * 60 * 60 * 1000)
      const matchesSearch =
        !searchTerm ||
        [
          study.testTitle,
          study.testAdmin?.email,
          study.id,
          getStudyMethodLabel(study),
          formatStudyStatus(study.status),
        ].some((value) =>
          String(value || '')
            .toLocaleLowerCase(locale.value)
            .includes(searchTerm),
        )
      return matchesMethod && matchesStatus && matchesResponse && matchesSearch
    })
})

const metrics = computed(() => [
  {
    key: 'users',
    label: t('superAdminDashboard.totalUsers'),
    value: users.value.length.toLocaleString(),
    caption: t('superAdminDashboard.registeredAccounts'),
    icon: 'mdi-account-group-outline',
    tone: 'violet',
  },
  {
    key: 'type-1',
    label: t('superAdminDashboard.type1'),
    value: userRoleDistribution.value
      .find((role) => role.key === 'type-1')
      .count.toLocaleString(),
    caption: t('superAdminDashboard.accountsWithType', { type: 1 }),
    icon: 'mdi-account-cog-outline',
    tone: 'blue',
  },
  {
    key: 'type-0',
    label: t('superAdminDashboard.type0'),
    value: userRoleDistribution.value
      .find((role) => role.key === 'type-0')
      .count.toLocaleString(),
    caption: t('superAdminDashboard.accountsWithType', { type: 0 }),
    icon: 'mdi-account-outline',
    tone: 'teal',
  },
  {
    key: 'studies',
    label: t('superAdminDashboard.totalStudies'),
    value: tests.value.length.toLocaleString(),
    caption: t('superAdminDashboard.platformStudies'),
    icon: 'mdi-flask-outline',
    tone: 'violet',
  },
  {
    key: 'active-studies',
    label: t('superAdminDashboard.activeStudies'),
    value: activeStudyCount.value.toLocaleString(),
    caption: t('superAdminDashboard.activeStudiesDescription'),
    icon: 'mdi-play-circle-outline',
    tone: 'teal',
  },
  {
    key: 'storage',
    label: t('superAdminDashboard.totalStorage'),
    value: formatMediaSize(totalStorageMB.value),
    caption: t('superAdminDashboard.storageUsageBasis'),
    icon: 'mdi-database-outline',
    tone: 'amber',
  },
])

const formattedUsers = computed(() =>
  users.value.map((user) => ({
    ...user,
    studiesCount: user.myTests ? Object.keys(user.myTests).length : 0,
    mediaSize: formatMediaSize(Number(user.storageUsageMB) || 0),
    username: user.username || t('superAdminDashboard.unnamedUser'),
  })),
)

const filteredUsers = computed(() =>
  formattedUsers.value.filter(
    (user) =>
      matchesSearch(user.username, search.value) ||
      matchesSearch(user.email, search.value),
  ),
)

const usersHeaders = computed(() => [
  { title: t('titles.drawer.name'), align: 'start', value: 'username' },
  {
    title: t('superAdminDashboard.studies'),
    value: 'studiesCount',
    align: 'center',
    sortable: true,
  },
  {
    title: t('superAdminDashboard.storage'),
    value: 'mediaSize',
    align: 'center',
    sortable: true,
    sortRaw: (a, b) => getUserStorageMB(a) - getUserStorageMB(b),
  },
  {
    title: t('titles.accessLevel'),
    value: 'accessLevel',
    align: 'center',
  },
  {
    title: t('titles.actions'),
    value: 'actions',
    align: 'end',
    sortable: false,
  },
])

const testsHeaders = computed(() => [
  { title: t('common.title'), align: 'start', value: 'testTitle' },
  {
    title: t('superAdminDashboard.method'),
    value: 'method',
  },
  {
    title: t('pages.listTests.createdBy'),
    value: 'testAdmin.email',
  },
  { title: t('superAdminDashboard.studyStatusLabel'), value: 'status' },
  {
    title: t('superAdminDashboard.lastActivity'),
    value: 'lastActivityTimestamp',
    sortable: true,
  },
  {
    title: t('superAdminDashboard.lastResponse'),
    value: 'lastResponseTimestamp',
    sortable: true,
  },
  {
    title: t('superAdminDashboard.participantsAndResponses'),
    value: 'studyDetails',
    sortable: false,
  },
  {
    title: t('titles.actions'),
    value: 'actions',
    align: 'end',
    sortable: false,
  },
])

const accessLevels = computed(() => [
  { title: t('profile.superAdmin'), level: 0 },
  { title: t('profile.admin'), level: 1 },
])

const dialogText = computed(
  () =>
    `${t('alerts.deleteUser')} ${
      userClicked.value ? userClicked.value.email : ''
    }`,
)

function initials(value) {
  return String(value || '?')
    .trim()
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')
}

function formatMediaSize(mb) {
  if (!Number.isFinite(mb) || mb <= 0) return '0 MB'
  const units = ['MB', 'GB', 'TB']
  let value = mb
  let unitIndex = 0
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }
  return `${Math.round(value * 10) / 10} ${units[unitIndex]}`
}

function getUserStorageMB(user) {
  const value = Number(user.storageUsageMB)
  return Number.isFinite(value) && value > 0 ? value : 0
}

function getStudyActivityDate(study) {
  const updateDate = parseDate(study?.updateDate)
  const creationDate = parseDate(study?.creationDate)
  if (!updateDate) return creationDate
  if (!creationDate) return updateDate
  return updateDate.getTime() >= creationDate.getTime()
    ? updateDate
    : creationDate
}

function parseDate(value) {
  if (value === null || value === undefined || value === '') return null
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value
  }
  if (typeof value?.toDate === 'function') {
    const date = value.toDate()
    return Number.isNaN(date.getTime()) ? null : date
  }

  const numericValue = Number(value)
  let dateValue = value
  if (Number.isFinite(numericValue) && numericValue > 0) {
    dateValue = numericValue < 1e12 ? numericValue * 1000 : numericValue
  }
  const date = new Date(dateValue)
  return Number.isNaN(date.getTime()) ? null : date
}

function getUserAccessLevel(accessLevel) {
  if (accessLevel === null || accessLevel === undefined || accessLevel === '') {
    return Number.NaN
  }
  return Number(accessLevel)
}

function formatDate(value) {
  const date = parseDate(value)
  if (!date) return '—'
  return date.toLocaleDateString(locale.value === 'es' ? 'es-ES' : 'en', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

function formatDateTime(value) {
  const date = parseDate(value)
  if (!date) return '—'
  return date.toLocaleString(locale.value === 'es' ? 'es-ES' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function isActiveStudy(status) {
  return ['active', 'in-progress', 'running'].includes(normalizeStatus(status))
}

function formatStudyStatus(status) {
  const normalized = normalizeStatus(status)
  const knownStatuses = ['active', 'draft', 'pending', 'finished', 'upcoming']
  if (knownStatuses.includes(normalized)) {
    return t(`superAdminDashboard.studyStatus.${normalized}`)
  }
  if (isActiveStudy(normalized))
    return t('superAdminDashboard.studyStatus.active')
  return status || t('superAdminDashboard.unknownStudyStatus')
}

function formatParticipantStatus(participant) {
  const status = normalizeStatus(
    participant?.status || (participant?.acceptedDate ? 'accepted' : 'pending'),
  )
  const knownStatuses = ['accepted', 'pending', 'rejected']
  return knownStatuses.includes(status)
    ? t(`superAdminDashboard.participantStatus.${status}`)
    : participant?.status || t('superAdminDashboard.participantStatus.pending')
}

function getStudyStatusColor(status) {
  const normalized = normalizeStatus(status)
  if (isActiveStudy(normalized)) return 'success'
  if (normalized === 'draft' || normalized === 'pending') return 'warning'
  return 'grey'
}

function normalizeStatus(status) {
  return String(status || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
}

function getAccessLevelColor(accessLevel) {
  if (getUserAccessLevel(accessLevel) === 0) return 'deep-purple'
  if (getUserAccessLevel(accessLevel) === 1) return 'blue'
  return 'grey'
}

function level(accessLevel) {
  return (
    accessLevels.value.find(
      (item) => item.level === getUserAccessLevel(accessLevel),
    )?.title || t('superAdminDashboard.unknownRole')
  )
}

async function loadDashboard() {
  if (refreshing.value) return
  refreshing.value = true
  loadError.value = ''
  responseSummaries.value = null
  recentResponseStudies.value = []
  responseDatesDialog.value = false
  store.commit('clearError')

  try {
    const userLoadResult = await store.dispatch('getAllUsers')
    if (userLoadResult instanceof Error) throw userLoadResult

    await store.dispatch('getAllStudies')
    studyDetailsCache.value = {}
    const studyError = store.getters.getError
    if (studyError?.errorCode === 'studyError') {
      throw new Error(studyError.message?.message || studyError.message)
    }
    const summaries = await store.dispatch(
      'getStudyResponseSummaries',
      tests.value,
    )
    const summaryByStudyId = new Map(
      summaries.map((summary) => [summary.studyId, summary]),
    )
    responseSummaries.value = summaryByStudyId
    recentResponseStudies.value = tests.value
      .map((study) => {
        const summary = summaryByStudyId.get(study.id)
        const latestResponseDate =
          summary?.latestResponseTimestamp == null
            ? null
            : new Date(summary.latestResponseTimestamp)
        return {
          ...study,
          responseCount: summary?.responseCount || 0,
          responseTimestamps: summary?.responseTimestamps || [],
          latestResponseDate,
          latestResponseTimestamp: latestResponseDate?.getTime() ?? 0,
        }
      })
      .filter((study) => study.responseCount > 0)
      .sort(
        (left, right) =>
          right.latestResponseTimestamp - left.latestResponseTimestamp,
      )
  } catch (error) {
    studyResponseFilter.value = 'all'
    loadError.value = error?.message || t('superAdminDashboard.loadError')
  } finally {
    refreshing.value = false
  }
}

function openResponseDates(study) {
  responseDatesStudy.value = study
  responseDatesDialog.value = true
}

function openRawData(collection, id) {
  rawDataPath.value = `${collection}/${id || ''}`
  rawDataDialog.value = true
}

function openUserDetails(user) {
  if (!user.id) {
    store.commit('SET_TOAST', {
      message: t('superAdminDashboard.rawDataMissingId'),
      type: 'error',
    })
    return
  }
  router.push({ name: 'SuperAdminUserDetail', params: { userId: user.id } })
}

async function openStudyDetails(study) {
  const request = ++studyDetailsRequestId
  selectedStudy.value = study
  studyDetails.value = null
  studyDetailsError.value = ''
  studyDetailsLoading.value = true
  studyDetailsDialog.value = true

  try {
    const details = await store.dispatch('getStudyAdminDetails', {
      studyId: study.id,
      answersDocId: study.answersDocId,
      testType: study.testType,
    })
    if (request !== studyDetailsRequestId || !studyDetailsDialog.value) return
    studyDetails.value = details
    studyDetailsCache.value = {
      ...studyDetailsCache.value,
      [study.id]: details,
    }
  } catch (error) {
    if (request === studyDetailsRequestId && studyDetailsDialog.value) {
      studyDetailsError.value =
        error?.message || t('superAdminDashboard.studyDetailsError')
    }
  } finally {
    if (request === studyDetailsRequestId && studyDetailsDialog.value) {
      studyDetailsLoading.value = false
    }
  }
}

watch(
  studyDetailsDialog,
  (open) => {
    if (!open) {
      studyDetailsRequestId += 1
      studyDetailsLoading.value = false
    }
  },
  { flush: 'sync' },
)
onBeforeUnmount(() => {
  studyDetailsRequestId += 1
})

function editUser(item) {
  const originalUser = users.value.find((user) => user.id === item.id)
  if (!originalUser) return
  editedIndex.value = users.value.indexOf(originalUser)
  editedUser.value = { ...originalUser }
  dialog.value = true
}

function close() {
  dialog.value = false
  nextTick(() => {
    editedUser.value = { ...defaultUser }
    editedIndex.value = -1
  })
}

async function save(user) {
  try {
    const result = await store.dispatch('updateLevel', {
      data: {
        uid: user.id,
        customClaims: { accessLevel: user.accessLevel },
      },
    })
    if (result instanceof Error) throw result
    close()
  } catch (error) {
    store.commit('SET_TOAST', {
      message: error?.message || t('superAdminDashboard.updateRoleError'),
      type: 'error',
    })
  }
}

function confirmDelete(item) {
  userClicked.value = item
  dialogDel.value = true
}

function closeDelete() {
  dialogDel.value = false
  userClicked.value = null
}

async function deleteUser(user) {
  if (!user) return
  try {
    await store.dispatch('deleteUser', user)
    closeDelete()
  } catch (error) {
    store.commit('SET_TOAST', {
      message: error?.message || t('superAdminDashboard.deleteUserError'),
      type: 'error',
    })
  }
}

function openManager(study) {
  const methodView = getMethodManagerView(study.testType, study.subType)
  if (!methodView) {
    store.commit('SET_TOAST', {
      message: t('superAdminDashboard.openStudyError'),
      type: 'error',
    })
    return
  }
  router.push({ name: methodView, params: { id: study.id } })
}

watch(dialog, (isOpen) => {
  if (!isOpen) close()
})

watch(tab, () => {
  search.value = ''
})

onMounted(loadDashboard)
</script>

<style scoped>
.superadmin-page {
  min-height: 100vh;
  background: #f5f7fb;
}

.superadmin-container {
  width: min(100%, 1480px);
  padding: 38px clamp(20px, 4vw, 64px) 64px;
}

.section-kicker {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.metrics-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 22px;
}

.metric-card {
  min-height: 145px;
  padding: 18px;
  border: 1px solid #e8ebf3;
  border-radius: 18px;
  background: #fff;
  box-shadow: 0 3px 12px rgb(25 33 61 / 3%);
}

.metric-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.metric-label {
  color: #667085;
  font-size: 0.82rem;
  font-weight: 600;
}

.metric-icon--violet {
  color: #6251bd;
  background: #f0edff;
}

.metric-icon--blue {
  color: #245b9c;
  background: #eaf3ff;
}

.metric-icon--teal {
  color: #166e67;
  background: #e8f7f4;
}

.metric-value {
  margin-top: 15px;
  color: #20243a;
  font-size: clamp(1.55rem, 2.3vw, 2rem);
  font-weight: 750;
  letter-spacing: -0.045em;
  line-height: 1;
}

.metric-caption {
  margin-top: 9px;
  color: #98a0b2;
  font-size: 0.76rem;
}

.analytics-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 22px;
}

.analytics-card {
  min-width: 0;
  padding: 22px 24px 18px;
  border: 1px solid #e8ebf3;
  border-radius: 18px;
  background: #fff;
  box-shadow: 0 3px 12px rgb(25 33 61 / 3%);
}

.analytics-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  color: #7064b6;
}

.analytics-heading h2 {
  margin: 0;
  color: #292d40;
  font-size: 1rem;
  font-weight: 700;
  letter-spacing: -0.015em;
}

.analytics-heading p {
  margin: 5px 0 0;
  color: #9299aa;
  font-size: 0.76rem;
  line-height: 1.5;
}

.recent-responses {
  margin-bottom: 40px;
  padding: 20px;
  border: 1px solid #e8ebf3;
  border-radius: 16px;
  background: #fbfcff;
}

.recent-responses-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  color: #7064b6;
}

.recent-responses-heading h2 {
  margin: 0;
  color: #292d40;
  font-size: 1rem;
  font-weight: 700;
}

.recent-responses-heading p {
  margin: 5px 0 0;
  color: #9299aa;
  font-size: 0.76rem;
  line-height: 1.5;
}

.recent-responses-list {
  display: flex;
  flex-direction: column;
  margin-top: 12px;
}

.recent-responses-more {
  align-self: center;
  margin-top: 8px;
}

.recent-response-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
  padding: 7px 0;
}

.recent-response-item {
  border-top: 1px solid #eef0f5;
}

.recent-response-details {
  color: #6251bd;
  font-size: 0.74rem;
}

.recent-response-details summary {
  cursor: pointer;
}

.recent-response-dates {
  margin: 8px 0 0;
  padding-left: 20px;
  color: #50576a;
  line-height: 1.8;
}

.recent-response-study {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 2px;
}

.recent-response-study strong {
  overflow-wrap: anywhere;
}

.recent-response-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 8px;
}

.recent-response-study strong {
  color: #35394c;
  font-size: 0.84rem;
}

.recent-response-metadata {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 3px 8px;
  color: #667085;
  font-size: 0.74rem;
}

.recent-response-owner {
  overflow-wrap: anywhere;
}

.recent-response-label {
  font-weight: 600;
}

.recent-response-date {
  color: #9299aa;
  font-size: 0.74rem;
}

.recent-response-count {
  flex: 0 0 auto;
  color: #50576a;
  font-size: 0.78rem;
  font-weight: 600;
}

.recent-responses-empty {
  padding: 20px 0 4px;
  color: #9299aa;
  font-size: 0.82rem;
  text-align: center;
}

.distribution-list,
.method-list {
  display: flex;
  flex-direction: column;
  gap: 17px;
  margin-top: 24px;
}

.distribution-row {
  display: grid;
  grid-template-columns: minmax(100px, 0.9fr) minmax(80px, 2fr) 40px;
  align-items: center;
  gap: 13px;
}

.distribution-label,
.method-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-width: 0;
}

.distribution-name,
.method-name {
  overflow: hidden;
  color: #50576a;
  font-size: 0.8rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.distribution-total,
.method-total {
  color: #35394c;
  font-size: 0.82rem;
  font-weight: 700;
}

.method-total span {
  margin-left: 4px;
  color: #9299aa;
  font-size: 0.71rem;
  font-weight: 500;
}

.distribution-track {
  display: block;
  width: 100%;
  height: 8px;
  overflow: hidden;
  appearance: none;
  border: 0;
  border-radius: 999px;
  background: #f0f1f6;
}

.distribution-track::-webkit-progress-bar {
  border-radius: 999px;
  background: #f0f1f6;
}

.distribution-track::-webkit-progress-value {
  border-radius: 999px;
  background: var(--progress-color, #7164c3);
}

.distribution-track::-moz-progress-bar {
  border-radius: 999px;
  background: var(--progress-color, #7164c3);
}

.distribution-track--violet::-webkit-progress-value,
.distribution-track--violet::-moz-progress-bar {
  background: #7164c3;
}

.distribution-track--blue::-webkit-progress-value,
.distribution-track--blue::-moz-progress-bar {
  background: #4a8ccf;
}

.distribution-track--teal::-webkit-progress-value,
.distribution-track--teal::-moz-progress-bar {
  background: #39a69a;
}

.distribution-track--amber::-webkit-progress-value,
.distribution-track--amber::-moz-progress-bar {
  background: #d7a24e;
}

.distribution-percent {
  color: #858da0;
  font-size: 0.74rem;
  text-align: right;
}

.method-list {
  gap: 15px;
}

.method-row {
  display: grid;
  grid-template-columns: minmax(130px, 1.1fr) minmax(70px, 1.7fr);
  align-items: center;
  gap: 13px;
}

.method-label {
  gap: 8px;
}

.method-name {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.method-name :deep(.v-icon) {
  flex: 0 0 auto;
  color: #777e91;
}

.chart-footnote {
  padding-top: 15px;
  margin-top: 20px;
  border-top: 1px solid #f0f1f5;
  color: #9299aa;
  font-size: 0.72rem;
  line-height: 1.5;
}

.analytics-empty {
  display: grid;
  min-height: 155px;
  place-items: center;
  color: #9299aa;
  font-size: 0.84rem;
}

.table-toolbar {
  display: grid;
  align-items: center;
  gap: 14px;
  padding: 18px 20px;
  border-bottom: 1px solid #edf0f5;
  background: #fcfcfe;
}

.user-toolbar {
  grid-template-columns: minmax(240px, 380px) auto;
}

.study-toolbar {
  grid-template-columns:
    minmax(220px, 1.5fr)
    repeat(3, minmax(150px, 0.8fr))
    auto auto;
}

.response-dates-list {
  max-height: 300px;
  overflow-y: auto;
  padding-left: 20px;
  color: #50576a;
  line-height: 1.8;
}

.toolbar-refresh {
  justify-self: start;
  white-space: nowrap;
}

.study-results-count {
  display: flex;
  min-width: max-content;
  align-items: baseline;
  justify-content: flex-end;
  gap: 6px;
  padding: 0 2px;
  color: #788196;
  font-size: 0.78rem;
}

.study-results-count strong {
  color: #353b4e;
  font-size: 1rem;
  font-weight: 700;
}

.table-muted {
  color: #9299aa;
}

.details-loading {
  display: grid;
  min-height: 150px;
  place-items: center;
}

.study-detail-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.study-detail-metrics > div {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 5px;
  padding: 15px;
  border: 1px solid #e8ebf3;
  border-radius: 14px;
  background: #fafbfe;
}

.study-detail-metrics span,
.study-detail-metrics small {
  color: #858da0;
  font-size: 0.75rem;
}

.study-detail-metrics strong {
  overflow-wrap: anywhere;
  color: #30364a;
  font-size: 1.15rem;
}

.study-detail-metrics .detail-owner {
  font-size: 0.88rem;
}

.participant-list-heading {
  margin: 22px 0 10px;
  color: #30364a;
  font-size: 0.95rem;
}

.participant-list {
  max-height: 250px;
  overflow-y: auto;
  border-top: 1px solid #edf0f5;
}

.participant-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 44px;
  padding: 7px 4px;
  border-bottom: 1px solid #edf0f5;
  color: #555d70;
  font-size: 0.82rem;
}

.search-field {
  width: 100%;
}

.study-filter-field {
  min-width: 0;
}

.management-card {
  overflow: hidden;
  border: 1px solid #e8ebf3;
  border-radius: 18px;
  background: #fff;
  box-shadow: 0 5px 18px rgb(25 33 61 / 4%);
}

.management-tabs {
  padding: 0 12px;
}

.management-tabs :deep(.v-tab) {
  min-height: 58px;
  color: #697386;
  font-size: 0.88rem;
  font-weight: 650;
  letter-spacing: 0;
  text-transform: none;
}

.management-tabs :deep(.v-tab--selected) {
  color: #51439d;
}

.tab-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 23px;
  height: 23px;
  padding: 0 6px;
  margin-left: 8px;
  border-radius: 999px;
  color: #6558a8;
  background: #f0edff;
  font-size: 0.7rem;
}

.platform-table :deep(.v-table__wrapper) {
  overflow-x: auto;
}

.platform-table :deep(th) {
  height: 48px !important;
  color: #667085 !important;
  background: #fafbfe;
  font-size: 0.74rem !important;
  font-weight: 700 !important;
  letter-spacing: 0.045em;
  text-transform: uppercase;
}

.platform-table :deep(td) {
  height: 66px !important;
  color: #42495b;
  font-size: 0.84rem;
}

.person-cell,
.study-title-cell {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 200px;
}

.person-initials {
  font-size: 0.72rem;
  font-weight: 750;
}

.person-copy {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.person-name,
.study-title {
  overflow: hidden;
  color: #30364a;
  font-size: 0.84rem;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.person-email,
.owner-value,
.date-value {
  color: #8a92a4;
  font-size: 0.76rem;
}

.table-number {
  color: #454b5e;
  font-weight: 650;
}

.storage-value {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: #667085;
  white-space: nowrap;
}

.study-title-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 34px;
  height: 34px;
  border-radius: 13px;
  color: #6558b5;
  background: #f0edff;
}

.row-actions {
  display: flex;
  justify-content: flex-end;
  gap: 2px;
}

.row-action-tooltip-target {
  display: inline-flex;
}

.user-detail-link {
  width: 100%;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.user-detail-link:hover .person-name {
  text-decoration: underline;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 9px;
  padding: 36px 16px;
  color: #9299aa;
  font-size: 0.86rem;
}

.action-dialog {
  padding: 22px 22px 12px;
  border-radius: 18px !important;
}

.dialog-heading {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 2px 2px 18px;
}

.dialog-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 43px;
  height: 43px;
  border-radius: 14px;
  color: #5e50ad;
  background: #f0edff;
}

.dialog-icon--danger {
  color: #9a3440;
  background: #fff0f1;
}

.dialog-heading h3 {
  margin: 0;
  color: #282c3d;
  font-size: 1.05rem;
  font-weight: 700;
}

.dialog-heading p {
  margin: 4px 0 0;
  color: #838b9c;
  font-size: 0.82rem;
}

.dialog-actions {
  padding: 10px 0 2px;
}

@media (max-width: 960px) {
  .metrics-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .analytics-grid {
    grid-template-columns: 1fr;
  }

  .study-toolbar {
    grid-template-columns: minmax(200px, 1fr) repeat(2, minmax(140px, 0.8fr));
  }
}

@media (max-width: 640px) {
  .superadmin-container {
    padding: 18px 14px 40px;
  }

  .metrics-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    margin-bottom: 16px;
  }

  .metric-card {
    min-height: 145px;
    padding: 16px;
    border-radius: 15px;
  }

  .metric-label {
    font-size: 0.73rem;
  }

  .metric-icon {
    width: 34px;
    height: 34px;
    border-radius: 11px;
  }

  .table-toolbar {
    gap: 10px;
    padding: 14px;
  }

  .user-toolbar,
  .study-toolbar {
    grid-template-columns: 1fr;
  }

  .study-results-count {
    justify-content: flex-start;
  }

  .recent-response-row {
    flex-wrap: wrap;
  }

  .recent-response-study {
    flex-basis: 100%;
  }

  .study-detail-metrics {
    grid-template-columns: 1fr;
  }

  .management-card {
    border-radius: 15px;
  }

  .analytics-card {
    padding: 18px 16px 15px;
    border-radius: 15px;
  }

  .distribution-row,
  .method-row {
    grid-template-columns: minmax(0, 1fr) 34px;
    row-gap: 8px;
  }

  .distribution-label,
  .method-label {
    grid-column: 1 / -1;
  }

  .distribution-percent {
    grid-column: 2;
  }

  .method-row .distribution-track {
    grid-column: 1 / -1;
  }
}
</style>
