import fs from 'fs'
import fetch from 'node-fetch'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'

// Anonymous accounts exist only so participants can answer a study from an
// invitation link that does not require login. Study reads require membership,
// while answer reads and updates do not require an invitation.

const projectId = 'demo-ruxailab-anonymous'
let testEnv

const anonymous = (uid) =>
  testEnv
    .authenticatedContext(uid, { firebase: { sign_in_provider: 'anonymous' } })
    .firestore()
const account = (uid) =>
  testEnv
    .authenticatedContext(uid, { firebase: { sign_in_provider: 'password' } })
    .firestore()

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
    const db = adminContext.firestore()
    await Promise.all([
      setDoc(doc(db, 'tests/study-1'), {
        testType: 'USER',
        testAdmin: { userDocId: 'owner' },
        isPublic: false,
        answersDocId: 'answers-1',
        studyRoleMap: { 'anon-joined': 5 },
      }),
      setDoc(doc(db, 'tests/public-study'), {
        testType: 'USER',
        testAdmin: { userDocId: 'owner' },
        isPublic: true,
        studyRoleMap: {},
      }),
      setDoc(doc(db, 'answers/public-answers'), {
        studyId: 'public-study',
        createdBy: 'owner',
        type: 'USER',
        taskAnswers: { finished: { submitted: true } },
      }),
      setDoc(doc(db, 'answers/answers-1'), {
        studyId: 'study-1',
        createdBy: 'owner',
        type: 'USER',
        taskAnswers: {},
      }),
      setDoc(doc(db, 'invites/invite-1'), {
        studyId: 'study-1',
        token: 'secret-token',
        isPublic: true,
        accessLevel: 5,
      }),
    ])
  })
})

describe('anonymous participants', () => {
  it('reads a joined study and updates only its own answer', async () => {
    await assertSucceeds(getDoc(doc(anonymous('anon-joined'), 'tests/study-1')))
    await assertSucceeds(
      updateDoc(doc(anonymous('anon-joined'), 'answers/answers-1'), {
        'taskAnswers.anon-joined': { progress: 50 },
      }),
    )
    await assertFails(
      updateDoc(doc(anonymous('anon-joined'), 'answers/answers-1'), {
        'taskAnswers.someone-else': { progress: 50 },
      }),
    )
  })

  describe('calibration access', () => {
    beforeEach(async () => {
      await testEnv.withSecurityRulesDisabled(async (adminContext) => {
        const db = adminContext.firestore()
        await Promise.all([
          setDoc(doc(db, 'calibrations/standalone'), {
            userId: 'owner', studyId: null, source: 'standalone', createdAt: 123,
          }),
          setDoc(doc(db, 'calibrations/study'), {
            userId: 'anon-joined', studyId: 'study-1',
          }),
        ])
      })
    })

    it('allows only the owner to update standalone results without changing identity', async () => {
      const ownerDoc = doc(account('owner'), 'calibrations/standalone')
      await assertSucceeds(updateDoc(ownerDoc, {
        calibName: 'example', pointNumber: 5, samplePerPoint: 90, radius: 20,
        offset: 100, backgroundColor: '#FFFFFFFF', pointColor: '#000000FF',
        customColors: false, models: 'Linear Regression', blinkFilter: true,
        leftEyeTreshold: 5, rightEyeTreshold: 5, index: 0, msPerCapture: 100,
        pattern: [{ x: 10, y: 20 }], mockPattern: [], threshold: 200,
        fromDashboard: false, runtime: { finished: true },
        modelComparison: null, updatedAt: serverTimestamp(),
      }))
      const saved = (await getDoc(ownerDoc)).data()
      expect(saved.createdAt).toBe(123)
      expect(saved.pattern).toEqual([{ x: 10, y: 20 }])
      for (const changed of [
        { userId: 'someone' }, { studyId: 'study-1' }, { source: 'study' },
        { createdAt: 456 }, { unexpected: true },
      ]) {
        await assertFails(updateDoc(ownerDoc, { ...changed, updatedAt: serverTimestamp() }))
      }
      await assertFails(updateDoc(ownerDoc, { pattern: [] }))
      await assertFails(updateDoc(doc(account('someone'), 'calibrations/standalone'), {
        pattern: [], updatedAt: serverTimestamp(),
      }))
      await assertFails(updateDoc(doc(anonymous('owner'), 'calibrations/standalone'), {
        pattern: [], updatedAt: serverTimestamp(),
      }))
      await assertFails(updateDoc(doc(account('anon-joined'), 'calibrations/study'), {
        pattern: [], updatedAt: serverTimestamp(),
      }))
      await assertFails(updateDoc(doc(account('owner'), 'calibrations/missing'), {
        pattern: [], updatedAt: serverTimestamp(),
      }))
    })

    it('limits standalone writes and queries to their owner', async () => {
      const owner = account('owner')
      await assertSucceeds(setDoc(doc(owner, 'calibrations/new'), {
        userId: 'owner', studyId: null, source: 'standalone',
      }))
      await assertFails(setDoc(doc(owner, 'calibrations/forged'), {
        userId: 'someone', studyId: null, source: 'standalone',
      }))
      await assertFails(setDoc(doc(anonymous('anon-joined'), 'calibrations/anonymous'), {
        userId: 'anon-joined', studyId: null, source: 'standalone',
      }))
      await assertSucceeds(getDocs(query(
        collection(owner, 'calibrations'), where('userId', '==', 'owner'),
      )))
      await assertFails(getDocs(collection(owner, 'calibrations')))
      await assertFails(getDoc(doc(account('someone'), 'calibrations/standalone')))
    })

    it('allows the participant and study owner to read study calibrations', async () => {
      await assertSucceeds(getDocs(query(
        collection(anonymous('anon-joined'), 'calibrations'),
        where('userId', '==', 'anon-joined'),
        where('studyId', '==', 'study-1'),
      )))
      await assertSucceeds(getDocs(query(
        collection(account('owner'), 'calibrations'),
        where('userId', '==', 'anon-joined'),
        where('studyId', '==', 'study-1'),
      )))
      await assertFails(getDoc(doc(anonymous('anon-other'), 'calibrations/study')))
      await assertFails(setDoc(doc(account('owner'), 'calibrations/study'), {
        userId: 'owner', studyId: null, source: 'standalone',
      }))
    })

    it('allows owners to query their studies and their study calibrations without granting access to others', async () => {
      const owner = account('owner')
      await testEnv.withSecurityRulesDisabled(async (adminContext) => {
        const db = adminContext.firestore()
        await Promise.all([
          setDoc(doc(db, 'tests/legacy-study'), { testAdmin: { userDocId: 'owner' } }),
          setDoc(doc(db, 'calibrations/legacy'), { userId: 'participant', studyId: 'legacy-study' }),
          ...Array.from({ length: 12 }, (_, index) =>
            setDoc(doc(db, `calibrations/extra-${index}`), {
              userId: `participant-${index}`, studyId: 'study-1',
            }),
          ),
        ])
      })
      await assertSucceeds(getDocs(query(
        collection(owner, 'tests'), where('testAdmin.userDocId', '==', 'owner'),
      )))
      await assertSucceeds(getDocs(query(
        collection(account('someone'), 'tests'), where('testAdmin.userDocId', '==', 'someone'),
      )))
      await assertSucceeds(getDocs(query(
        collection(owner, 'calibrations'), where('studyId', '==', 'study-1'),
      )))
      await assertSucceeds(getDocs(query(
        collection(owner, 'calibrations'), where('studyId', '==', 'legacy-study'),
      )))
      await assertFails(getDocs(query(
        collection(account('someone'), 'calibrations'), where('studyId', '==', 'study-1'),
      )))
      await assertFails(getDocs(query(
        collection(anonymous('anon-joined'), 'calibrations'), where('studyId', '==', 'study-1'),
      )))
    })
  })

  it('cannot read studies they did not join, even public ones', async () => {
    await assertFails(getDoc(doc(anonymous('anon-other'), 'tests/study-1')))
    await assertFails(getDoc(doc(anonymous('anon-other'), 'tests/public-study')))
    await assertSucceeds(getDoc(doc(account('someone'), 'tests/public-study')))
  })

  it('cannot create profiles, studies or other account data', async () => {
    await assertFails(
      setDoc(doc(anonymous('anon-joined'), 'users/anon-joined'), {
        accessLevel: 1,
      }),
    )
    await assertFails(
      setDoc(doc(anonymous('anon-joined'), 'tests/new-study'), {
        testAdmin: { userDocId: 'anon-joined' },
        studyRoleMap: {},
      }),
    )
    await assertFails(
      addDoc(collection(anonymous('anon-joined'), 'templates'), { name: 'x' }),
    )
  })
})

describe('invitations and memberships', () => {
  it('are never read or written directly from the browser', async () => {
    for (const db of [
      account('someone'),
      anonymous('anon-joined'),
      testEnv.unauthenticatedContext().firestore(),
    ]) {
      await assertFails(getDocs(collection(db, 'invites')))
      await assertFails(getDoc(doc(db, 'invites/invite-1')))
      await assertFails(
        addDoc(collection(db, 'invites'), {
          studyId: 'study-1',
          token: 'forged',
          isPublic: true,
          accessLevel: 0,
        }),
      )
    }
  })

  it('cannot create participant records from the browser', async () => {
    await assertFails(
      setDoc(doc(account('someone'), 'tests/study-1/participants/p-1'), {
        userDocId: 'someone',
        accessLevel: 0,
        status: 'pending',
      }),
    )
  })
})

describe('public studies', () => {
  it('let any real account save only its own answer', async () => {
    await assertSucceeds(
      updateDoc(doc(account('visitor'), 'answers/public-answers'), {
        'taskAnswers.visitor': { progress: 10 },
      }),
    )
    await assertFails(
      updateDoc(doc(account('visitor'), 'answers/public-answers'), {
        'taskAnswers.someone-else': { progress: 10 },
      }),
    )
  })

  it('allow an account to reopen its own submitted answer', async () => {
    await assertSucceeds(
      updateDoc(doc(account('finished'), 'answers/public-answers'), {
        'taskAnswers.finished': { submitted: false },
      }),
    )
  })

  it('allow anonymous accounts without an invitation to save their own answer', async () => {
    await assertSucceeds(
      updateDoc(doc(anonymous('anon-other'), 'answers/public-answers'), {
        'taskAnswers.anon-other': { progress: 10 },
      }),
    )
    await assertFails(
      updateDoc(doc(anonymous('anon-other'), 'answers/public-answers'), {
        'taskAnswers.finished': { progress: 10 },
      }),
    )
    await assertFails(
      updateDoc(
        doc(testEnv.unauthenticatedContext().firestore(), 'answers/public-answers'),
        { 'taskAnswers.finished': { progress: 10 } },
      ),
    )
  })
})
