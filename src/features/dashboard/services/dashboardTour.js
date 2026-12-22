import {
  doc,
  getFirestore,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore'

// Claim the first display atomically so simultaneous devices cannot both show it.
export async function claimDashboardTour(userId, alreadySeen, isEligible) {
  const userRef = doc(getFirestore(), 'users', userId)
  return runTransaction(getFirestore(), async (transaction) => {
    const snapshot = await transaction.get(userRef)
    if (
      !snapshot.exists() ||
      snapshot.data().dashboardTourSeenAt ||
      !isEligible()
    ) {
      return false
    }
    transaction.update(userRef, { dashboardTourSeenAt: serverTimestamp() })
    return !alreadySeen
  })
}
