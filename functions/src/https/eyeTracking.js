import { admin, functions } from '../core/firebase/f.firebase.js'
import logger from '../utils/logger.js'
import { createHash, randomBytes } from 'node:crypto'

const calibrationCorsOrigins = (process.env.EYE_LAB_CORS_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

const grantRef = (db, token) =>
  db.collection('calibrationGrants').doc(
    createHash('sha256').update(token).digest('hex'),
  )

const getBearerToken = (req) => {
  const match = /^Bearer ([a-f0-9]{64})$/.exec(req.get('Authorization') || '')
  return match?.[1] || null
}

export const createCalibrationGrant = functions.onCall({
  handler: async (request) => {
    const uid = request.auth?.uid
    const studyId = request.data?.studyId
    if (!uid) throw new functions.https.HttpsError('unauthenticated', 'Authentication required')
    if (typeof studyId !== 'string' || !studyId || studyId.includes('/')) {
      throw new functions.https.HttpsError('invalid-argument', 'Invalid study')
    }

    const db = admin.firestore()
    const study = await db.collection('tests').doc(studyId).get()
    if (!study.exists) throw new functions.https.HttpsError('not-found', 'Study not found')
    const data = study.data()
    const role = data.studyRoleMap?.[uid]
    const isAnonymous = request.auth.token.firebase?.sign_in_provider === 'anonymous'
    let allowed = data.testType === 'USER' && (
      (!isAnonymous && data.isPublic === true) ||
      data.testAdmin?.userDocId === uid ||
      [0, 3, 4, 5].includes(role)
    )
    if (!allowed && !isAnonymous && data.testType === 'USER') {
      const user = await db.collection('users').doc(uid).get()
      allowed = user.exists && user.data().accessLevel === 0
    }
    if (!allowed) throw new functions.https.HttpsError('permission-denied', 'Study access denied')

    const token = randomBytes(32).toString('hex')
    await grantRef(db, token).set({
      userId: uid,
      studyId,
      expiresAt: admin.firestore.Timestamp.fromMillis(Date.now() + 2 * 60 * 60 * 1000),
    })
    return { token }
  },
})

export const receiveCalibration = functions.onRequest({
  options: {
    cors: calibrationCorsOrigins,
  },
  handler: async (req, res) => {
    if (req.method !== 'POST') {
      return res.status(405).send('Method Not Allowed')
    }

    try {
      const token = getBearerToken(req)
      if (!token) return res.status(401).json({ error: 'Authorization required' })
      const {
        session_id,
        screen_height,
        screen_width,
        k,
        model,
        timestamp,
        fixed_points,
        calib_points,
      } = req.body

      logger.info('receiveCalibration payload ids', {
        session_id,
        fixedPoints: Array.isArray(fixed_points) ? fixed_points.length : null,
        calibPoints: Array.isArray(calib_points) ? calib_points.length : null,
      })

      if (!session_id) {
        return res.status(400).json({
          error: 'session_id is required',
        })
      }

      if (!Array.isArray(fixed_points)) {
        return res.status(400).json({
          error: 'fixed_points must be an array',
        })
      }

      if (!Array.isArray(calib_points)) {
        return res.status(400).json({
          error: 'calib_points must be an array',
        })
      }

      const db = admin.firestore()

      const calibRef = db.collection('calibrations').doc()
      const calibId = calibRef.id
      const grant = grantRef(db, token)
      const calibrationData = await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(grant)
        const authorization = snapshot.data()
        if (!snapshot.exists || authorization.expiresAt.toMillis() <= Date.now()) {
          return null
        }
        const data = {
          sessionId: session_id,
          screenHeight: screen_height,
          screenWidth: screen_width,
          k,
          model,
          userId: authorization.userId,
          studyId: authorization.studyId,
          timestamp: timestamp || null,
          fixedPoints: fixed_points,
          calibPoints: calib_points,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        }
        transaction.set(calibRef, data)
        transaction.delete(grant)
        return data
      })
      if (!calibrationData) return res.status(401).json({ error: 'Invalid or expired authorization' })

      logger.info('receiveCalibration saved', {
        calibId,
        userId: calibrationData.userId,
        sessionId: calibrationData.sessionId,
      })

      return res.status(200).json({
        message: 'Calibration saved successfully',
        calibrationId: calibId,
      })
    } catch (error) {
      logger.error('Error saving calibration:', { error })

      return res.status(500).json({
        error: error instanceof Error ? error.message : 'Unknown error',
      })
    }
  },
})

export const getCalibrationConfig = functions.onRequest({
  options: {
    cors: calibrationCorsOrigins,
  },
  handler: async (req, res) => {
    if (req.method !== 'GET') {
      return res.status(405).send('Method Not Allowed')
    }

    try {
      const { testId } = req.query

      if (!testId) {
        return res.status(400).json({ error: 'testId is required' })
      }

      const db = admin.firestore()
      const testRef = db.collection('tests').doc(testId)
      const testDoc = await testRef.get()

      if (!testDoc.exists) {
        return res.status(404).json({ error: 'Test not found' })
      }

      const testData = testDoc.data()
      const calibrationConfig = testData.calibrationConfig || null

      if (!calibrationConfig) {
        return res
          .status(404)
          .json({ error: 'Calibration config not found in test' })
      }

      return res.status(200).json({
        testId,
        calibrationConfig,
      })
    } catch (error) {
      logger.error('Error getting calibration config:', { error })
      return res.status(500).json({ error: error.message })
    }
  },
})
