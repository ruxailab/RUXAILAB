import crypto from 'crypto'
import {
  FirestoreAnswerRepository,
  FirestoreStudyRepository,
} from '../../../shared/repositories/index.js'
import { FirestoreBrowserSignalSessionRepository } from '../repositories/FirestoreBrowserSignalSessionRepository.js'
import { BrowserSignalCaptureService } from './BrowserSignalCaptureService.js'

/**
 * @returns {string}
 */
function projectIdFromEnv() {
  if (process.env.GCLOUD_PROJECT) return process.env.GCLOUD_PROJECT
  if (process.env.GCP_PROJECT) return process.env.GCP_PROJECT
  if (!process.env.FIREBASE_CONFIG) return null
  try {
    return JSON.parse(process.env.FIREBASE_CONFIG).projectId || null
  } catch {
    return null
  }
}

function defaultIngestUrl() {
  const projectId = projectIdFromEnv()
  const region = process.env.RUXAILAB_FUNCTIONS_REGION || 'europe-west6'
  if (!projectId) return '/ingestBrowserSignals'
  return `https://${region}-${projectId}.cloudfunctions.net/ingestBrowserSignals`
}

/**
 * @param {FirebaseFirestore.Firestore} db
 * @param {{ serverTimestamp: Function }} FieldValue
 * @param {{ bucket: Function }} storage
 * @returns {BrowserSignalCaptureService}
 */
export function buildBrowserSignalCaptureService(db, FieldValue, storage) {
  return new BrowserSignalCaptureService({
    sessionRepository: new FirestoreBrowserSignalSessionRepository(db),
    studyRepository: new FirestoreStudyRepository(db),
    answerRepository: new FirestoreAnswerRepository(db),
    db,
    FieldValue,
    storage,
    now: () => Date.now(),
    createToken: () => crypto.randomBytes(32).toString('hex'),
    createCaptureSessionId: () => crypto.randomBytes(16).toString('hex'),
    resolveIngestUrl: defaultIngestUrl,
    hashToken: (token) =>
      crypto.createHash('sha256').update(String(token)).digest('hex'),
  })
}

/**
 * @param {{ firestore: Function, storage: Function }} admin
 * @returns {BrowserSignalCaptureService}
 */
export function buildBrowserSignalCaptureServiceFromAdmin(admin) {
  return buildBrowserSignalCaptureService(
    admin.firestore(),
    admin.firestore.FieldValue,
    admin.storage(),
  )
}
