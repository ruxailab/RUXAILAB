import fs from 'fs'
import fetch from 'node-fetch'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing'
import { get, ref, remove, set, update } from 'firebase/database'

const projectId = 'demo-ruxailab-video-call-rooms'
const roomId = 'study-1'
let testEnv

const signedOut = () => testEnv.unauthenticatedContext().database()
const participant = () =>
  testEnv.authenticatedContext('participant-1').database()
const anonymousParticipant = () =>
  testEnv
    .authenticatedContext('anonymous-1', {
      firebase: { sign_in_provider: 'anonymous' },
    })
    .database()

const callMember = { id: 'participant-1', joinedAt: 10 }

beforeAll(async () => {
  global.fetch = fetch
  testEnv = await initializeTestEnvironment({
    projectId,
    database: { rules: fs.readFileSync('database.rules.json', 'utf8') },
  })
})

afterAll(async () => {
  await testEnv.cleanup()
})

beforeEach(async () => {
  await testEnv.clearDatabase()
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await set(ref(context.database(), `rooms/${roomId}`), {
      showVideoCall: true,
    })
    await set(
      ref(context.database(), `calls/${roomId}/participants/participant-1`),
      callMember,
    )
  })
})

describe('video call rooms', () => {
  it('lets signed-in and anonymous participants use a room', async () => {
    for (const db of [participant(), anonymousParticipant()]) {
      await assertSucceeds(get(ref(db, `rooms/${roomId}`)))
      await assertSucceeds(
        update(ref(db, `rooms/${roomId}`), { showVideoCall: false }),
      )
      await assertSucceeds(get(ref(db, `calls/${roomId}/participants`)))
      await assertSucceeds(
        set(ref(db, `calls/${roomId}/signals/participant-1`), {
          type: 'offer',
        }),
      )
    }
    await assertSucceeds(remove(ref(participant(), `calls/${roomId}`)))
  })

  it('denies signed-out visitors any read or write', async () => {
    await assertFails(get(ref(signedOut(), `rooms/${roomId}`)))
    await assertFails(
      set(ref(signedOut(), `rooms/${roomId}`), { showVideoCall: false }),
    )
    await assertFails(get(ref(signedOut(), `calls/${roomId}`)))
    await assertFails(
      set(ref(signedOut(), `calls/${roomId}/signals/participant-1`), {
        type: 'offer',
      }),
    )
    await assertFails(remove(ref(signedOut(), `calls/${roomId}`)))
  })

  it('does not let anyone list every room or call', async () => {
    await assertFails(get(ref(participant(), 'rooms')))
    await assertFails(get(ref(participant(), 'calls')))
    await assertFails(get(ref(signedOut(), 'rooms')))
    await assertFails(get(ref(signedOut(), 'calls')))
  })
})
