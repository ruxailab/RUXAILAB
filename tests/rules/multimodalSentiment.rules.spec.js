import fs from 'fs'
import fetch from 'node-fetch'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore'

const projectId = 'demo-ruxailab-multimodal-sentiment'
let testEnv

const anonymous = (uid) =>
  testEnv
    .authenticatedContext(uid, { firebase: { sign_in_provider: 'anonymous' } })
    .firestore()
const account = (uid) =>
  testEnv
    .authenticatedContext(uid, { firebase: { sign_in_provider: 'password' } })
    .firestore()

const result = () => ({
  answersDocId: 'answers-1',
  userDocId: 'participant-1',
  taskId: '0',
  studyId: 'study-1',
  report: { sentiment: 'neutral' },
})

beforeAll(async () => {
  global.fetch = fetch
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: { rules: fs.readFileSync('firestore.rules', 'utf8') },
  })
})

afterAll(async () => {
  await testEnv.cleanup()
})

beforeEach(async () => {
  await testEnv.clearFirestore()
  await testEnv.withSecurityRulesDisabled(async (adminContext) => {
    await setDoc(
      doc(adminContext.firestore(), 'multimodalSentiment/task-result'),
      result(),
    )
  })
})

describe('multimodalSentiment/{document=**}', () => {
  it('lets a signed-in account read one task result', async () => {
    const snap = await assertSucceeds(
      getDoc(doc(account('manager'), 'multimodalSentiment/task-result')),
    )
    expect(snap.data()).toMatchObject({
      studyId: 'study-1',
      taskId: '0',
    })
  })

  it('stops anonymous and signed-out clients from reading a task result', async () => {
    await assertFails(
      getDoc(doc(anonymous('participant'), 'multimodalSentiment/task-result')),
    )
    await assertFails(
      getDoc(
        doc(
          testEnv.unauthenticatedContext().firestore(),
          'multimodalSentiment/task-result',
        ),
      ),
    )
  })

  it('stops clients from listing or writing the collection', async () => {
    const db = account('manager')
    await assertFails(getDocs(collection(db, 'multimodalSentiment')))
    await assertFails(
      setDoc(doc(db, 'multimodalSentiment/other-task'), result()),
    )
    await assertFails(
      updateDoc(doc(db, 'multimodalSentiment/task-result'), {
        report: { sentiment: 'positive' },
      }),
    )
    await assertFails(deleteDoc(doc(db, 'multimodalSentiment/task-result')))
  })
})
