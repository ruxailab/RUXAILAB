import fs from 'fs'
import fetch from 'node-fetch'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  collection,
  collectionGroup,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  or,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'

const projectId = 'demo-ruxailab-user-profile'
let testEnv

const context = (uid) => testEnv.authenticatedContext(uid)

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
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await Promise.all([
      setDoc(doc(db, 'users/owner'), {
        accessLevel: 1,
        email: 'owner@example.com',
        username: 'owner',
        contactNo: '+1 555 0100',
        country: 'BR',
        profileImage: 'https://example.com/owner.png',
        storageUsageMB: 12,
        myTests: { 'study-1': { role: 0 } },
        myAnswers: { 'study-1': { answerId: 'answers-1' } },
      }),
      setDoc(doc(db, 'users/stranger'), {
        accessLevel: 1,
        email: 'stranger@example.com',
      }),
      setDoc(doc(db, 'users/superadmin'), {
        accessLevel: 0,
        email: 'super@example.com',
      }),
      setDoc(doc(db, 'users/staff'), { accessLevel: 1 }),
      setDoc(doc(db, 'users/member'), { accessLevel: 1 }),
      setDoc(doc(db, 'users/collaborator'), {
        accessLevel: 1,
        username: 'Unchanged',
        storageUsageMB: 12,
        myTests: { 'study-1': { role: 1 }, 'study-2': { role: 1 } },
        myAnswers: {
          'study-1': { accessLevel: 1, progress: 50 },
          'study-2': { progress: 25 },
        },
      }),
      setDoc(doc(db, 'tests/study-1'), {
        testAdmin: { userDocId: 'owner' },
        studyRoleMap: { staff: 0, member: 1, collaborator: 1 },
      }),
      setDoc(doc(db, 'tests/study-2'), {
        testAdmin: { userDocId: 'stranger' },
        studyRoleMap: {},
      }),
      setDoc(doc(db, 'tests/study-1/participants/accepted'), {
        userDocId: 'collaborator',
        email: 'user@example.com',
      }),
      setDoc(doc(db, 'tests/study-2/participants/pending'), {
        email: 'user@example.com',
      }),
      setDoc(doc(db, 'tests/study-2/participants/unrelated'), {
        userDocId: 'another-user',
        email: 'another@example.com',
      }),
      setDoc(doc(db, 'users/owner/notifications/notification-1'), {
        title: 'Private notification',
      }),
    ])
  })
})

describe('users/{userId} profile ownership', () => {
  it('limits profile and notification reads to the owner or a superadmin', async () => {
    await assertSucceeds(getDoc(doc(context('owner').firestore(), 'users/owner')))
    await assertSucceeds(getDoc(doc(context('superadmin').firestore(), 'users/owner')))
    await assertFails(getDoc(doc(context('stranger').firestore(), 'users/owner')))
    await assertFails(getDoc(doc(context('staff').firestore(), 'users/collaborator')))

    const notifications = (db) => getDocs(collection(db, 'users/owner/notifications'))
    await assertSucceeds(notifications(context('owner').firestore()))
    await assertSucceeds(notifications(context('superadmin').firestore()))
    await assertFails(notifications(context('stranger').firestore()))

    await assertSucceeds(setDoc(
      doc(context('owner').firestore(), 'users/owner/notifications/notification-2'),
      { title: 'Updated by owner' },
    ))
    await assertSucceeds(setDoc(
      doc(context('superadmin').firestore(), 'users/owner/notifications/notification-3'),
      { title: 'Updated by superadmin' },
    ))
    await assertFails(setDoc(
      doc(context('stranger').firestore(), 'users/owner/notifications/notification-4'),
      { title: 'Unauthorized' },
    ))
    const savedNotifications = await notifications(context('superadmin').firestore())
    expect(savedNotifications.docs.map((snapshot) => snapshot.id).sort()).toEqual([
      'notification-1',
      'notification-2',
      'notification-3',
    ])
  })

  it('lets only superadmins query participant associations across studies', async () => {
    const participantsQuery = (db) => query(collectionGroup(db, 'participants'), or(
      where('userDocId', '==', 'collaborator'),
      where('email', 'in', ['user@example.com']),
    ))
    const result = await assertSucceeds(getDocs(participantsQuery(context('superadmin').firestore())))
    expect(result.docs.map((snapshot) => snapshot.ref.path).sort()).toEqual([
      'tests/study-1/participants/accepted',
      'tests/study-2/participants/pending',
    ])
    for (const uid of ['owner', 'staff', 'member', 'stranger']) {
      await assertFails(getDocs(participantsQuery(context(uid).firestore())))
    }
    await assertFails(getDocs(participantsQuery(testEnv.unauthenticatedContext().firestore())))
    await assertFails(setDoc(doc(context('superadmin').firestore(), 'tests/study-1/participants/new'), {
      userDocId: 'injected',
    }))
  })

  it('lets a user edit their own profile', async () => {
    await assertSucceeds(
      updateDoc(doc(context('owner').firestore(), 'users/owner'), {
        username: 'renamed',
        contactNo: '+1 555 0199',
        country: 'PT',
        profileImage: 'https://example.com/new.png',
      }),
    )
  })

  it('stops a signed-in user from editing another profile', async () => {
    const strangerDb = context('stranger').firestore()

    await assertFails(
      updateDoc(doc(strangerDb, 'users/owner'), {
        username: 'pwned',
        email: 'attacker-controlled@example.com',
      }),
    )
    await assertFails(
      updateDoc(doc(strangerDb, 'users/owner'), {
        profileImage: 'https://example.com/attacker.png',
      }),
    )
  })

  it('stops a signed-in user from rewriting another storage counter', async () => {
    await assertFails(
      updateDoc(doc(context('stranger').firestore(), 'users/owner'), {
        storageUsageMB: 999999,
      }),
    )
  })

  it('stops profile fields riding along with a membership change', async () => {
    await assertFails(
      updateDoc(doc(context('stranger').firestore(), 'users/owner'), {
        'myAnswers.study-1': deleteField(),
        email: 'attacker-controlled@example.com',
      }),
    )
  })

  it('denies cross-user membership deletions even when no profile fields change', async () => {
    const strangerDb = context('stranger').firestore()

    await expect(
      updateDoc(doc(strangerDb, 'users/owner'), {
        'myAnswers.study-1': deleteField(),
      }),
    ).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(
      updateDoc(doc(strangerDb, 'users/owner'), {
        'myTests.study-1': deleteField(),
      }),
    ).rejects.toMatchObject({ code: 'permission-denied' })
  })

  it('denies cross-user membership additions, replacements and whole-map rewrites', async () => {
    const ownerRef = doc(context('stranger').firestore(), 'users/owner')
    for (const patch of [
      { 'myTests.injected': { role: 0 } },
      { 'myAnswers.study-1': { answerId: 'forged' } },
      { myTests: {}, myAnswers: {} },
    ]) {
      await expect(updateDoc(ownerRef, patch)).rejects.toMatchObject({
        code: 'permission-denied',
      })
    }
  })

  it('keeps the account owner and superadmin able to manage membership pointers', async () => {
    await assertSucceeds(updateDoc(doc(context('owner').firestore(), 'users/owner'), {
      'myAnswers.study-1': deleteField(),
    }))
    await assertSucceeds(updateDoc(doc(context('superadmin').firestore(), 'users/owner'), {
      'myTests.study-1': deleteField(),
    }))
    const owner = (await getDoc(doc(context('owner').firestore(), 'users/owner'))).data()
    expect(owner.myTests).toEqual({})
    expect(owner.myAnswers).toEqual({})
  })

  it('requires a scoped marker for direct study administrator reference writes', async () => {
    const staffDb = context('staff').firestore()
    await assertFails(updateDoc(doc(staffDb, 'users/owner'), {
      'myTests.study-1': deleteField(),
      'myAnswers.study-1': deleteField(),
    }))
    await assertSucceeds(deleteDoc(doc(staffDb, 'tests/study-1')))
    const deletedStudy = await getDoc(doc(context('superadmin').firestore(), 'tests/study-1'))
    expect(deletedStudy.exists()).toBe(false)
  })

  it.each(['owner', 'staff'])('allows %s to update and remove only the administered study references', async (uid) => {
    const ref = doc(context(uid).firestore(), 'users/collaborator')
    await assertSucceeds(updateDoc(ref, {
      studyMembershipUpdateId: 'study-1',
      'myAnswers.study-1': { accessLevel: 2, progress: 50 },
    }))
    await assertSucceeds(updateDoc(ref, {
      studyMembershipUpdateId: 'study-1',
      'myAnswers.study-1': deleteField(),
    }))

    let remaining
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const snapshot = await getDoc(doc(ctx.firestore(), 'users/collaborator'))
      remaining = snapshot.data()
    })
    delete remaining.myTests['study-1']
    await assertSucceeds(updateDoc(ref, remaining))
    let updated
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const snapshot = await getDoc(doc(ctx.firestore(), 'users/collaborator'))
      updated = snapshot.data()
    })
    expect(updated).toEqual({
      accessLevel: 1,
      username: 'Unchanged',
      storageUsageMB: 12,
      studyMembershipUpdateId: 'study-1',
      myTests: { 'study-2': { role: 1 } },
      myAnswers: { 'study-2': { progress: 25 } },
    })
  })

  it.each(['stranger', 'member'])('denies scoped cross-user writes by non-administrator %s', async (uid) => {
    await expect(updateDoc(doc(context(uid).firestore(), 'users/collaborator'), {
      studyMembershipUpdateId: 'study-1',
      'myAnswers.study-1': deleteField(),
    })).rejects.toMatchObject({ code: 'permission-denied' })
  })

  it('denies changes to other studies or profile fields even with an authorized marker', async () => {
    const ref = doc(context('staff').firestore(), 'users/collaborator')
    for (const patch of [
      { studyMembershipUpdateId: 'study-2', 'myAnswers.study-2': deleteField() },
      { studyMembershipUpdateId: 'study-1', 'myAnswers.study-2': deleteField() },
      { studyMembershipUpdateId: 'study-1', myTests: {}, myAnswers: {} },
      { studyMembershipUpdateId: 'study-1', 'myAnswers.study-1': deleteField(), username: 'Changed' },
      { studyMembershipUpdateId: 'missing-study', 'myAnswers.study-1': deleteField() },
      { studyMembershipUpdateId: 'nested/path', 'myAnswers.study-1': deleteField() },
    ]) {
      await expect(updateDoc(ref, patch)).rejects.toMatchObject({
        code: 'permission-denied',
      })
    }
  })

  it('does not let an administrator add references to an unrelated account', async () => {
    await expect(updateDoc(doc(context('staff').firestore(), 'users/stranger'), {
      studyMembershipUpdateId: 'study-1',
      'myTests.study-1': { role: 1 },
    })).rejects.toMatchObject({ code: 'permission-denied' })
  })

  it('keeps the platform access level immutable for ordinary users', async () => {
    await assertFails(
      updateDoc(doc(context('owner').firestore(), 'users/owner'), {
        accessLevel: 0,
      }),
    )
    await assertFails(
      updateDoc(doc(context('stranger').firestore(), 'users/owner'), {
        accessLevel: 0,
      }),
    )
  })

  it('still lets a super admin manage any profile', async () => {
    await assertSucceeds(
      updateDoc(doc(context('superadmin').firestore(), 'users/owner'), {
        accessLevel: 0,
        username: 'promoted',
      }),
    )
  })
})
