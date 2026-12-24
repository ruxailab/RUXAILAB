import {
  admin,
  functions,
  requireAuth,
  mapHttpsError,
} from '../core/firebase/index.js'
import { fail } from '../core/errors.js'
import { requireSuperAdmin } from '../shared/auth/index.js'
import logger from '../utils/logger.js'

export const copyTestStructureToStudy = functions.onCall({
  middlewares: [
    mapHttpsError(functions, 'Failed to copy testStructure'),
    requireAuth,
    requireSuperAdmin,
  ],
  handler: async (request) => {
    const db = admin.firestore()
    const { sourceStudyId, targetStudyId } = request.data || {}

    if (!sourceStudyId || !targetStudyId) {
      fail('invalid-argument', 'sourceStudyId and targetStudyId are required')
    }

    if (sourceStudyId === targetStudyId) {
      fail('invalid-argument', 'Source and target studies must be different')
    }

    const sourceRef = db.collection('tests').doc(sourceStudyId)
    const targetRef = db.collection('tests').doc(targetStudyId)

    const [sourceSnap, targetSnap] = await Promise.all([
      sourceRef.get(),
      targetRef.get(),
    ])

    if (!sourceSnap.exists) {
      fail('not-found', `Source study ${sourceStudyId} not found`)
    }

    if (!targetSnap.exists) {
      fail('not-found', `Target study ${targetStudyId} not found`)
    }

    const sourceData = sourceSnap.data()

    if (!Array.isArray(sourceData.testStructure)) {
      fail(
        'invalid-argument',
        'Source study does not have a valid testStructure array',
      )
    }

    await targetRef.update({
      testStructure: sourceData.testStructure,
    })

    logger.info(
      `Copied testStructure from study ${sourceStudyId} to ${targetStudyId}`,
    )

    return {
      success: true,
      sourceStudyId,
      targetStudyId,
      testStructureLength: sourceData.testStructure.length,
    }
  },
})
