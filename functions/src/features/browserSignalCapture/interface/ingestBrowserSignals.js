import { admin, functions } from '../../../core/firebase/index.js'
import { AppError } from '../../../core/errors.js'
import logger from '../../../utils/logger.js'
import { buildBrowserSignalCaptureServiceFromAdmin } from '../service/buildBrowserSignalCaptureService.js'

const corsOrigins = (process.env.BROWSER_SIGNAL_CORS_ORIGINS || '*')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

/**
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 */
function applyCors(req, res) {
  const requestOrigin = req.get('origin')
  if (corsOrigins.includes('*')) {
    res.set('Access-Control-Allow-Origin', '*')
  } else if (requestOrigin && corsOrigins.includes(requestOrigin)) {
    res.set('Access-Control-Allow-Origin', requestOrigin)
  }
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.set(
    'Access-Control-Allow-Headers',
    'Authorization, Content-Type, X-Capture-Session-Id, X-Study-Id',
  )
}

/**
 * Capture host POSTs NDJSON (or a failed outcome JSON) with Bearer token.
 */
export const ingestBrowserSignals = functions.onRequest({
  options: {
    cors: false,
    memory: '512MiB',
    timeoutSeconds: 120,
  },
  handler: async (req, res) => {
    applyCors(req, res)
    if (req.method === 'OPTIONS') {
      return res.status(204).send('')
    }
    if (req.method !== 'POST') {
      return res.status(405).send('Method Not Allowed')
    }

    try {
      const authHeader = String(req.get('authorization') || '')
      const match = /^Bearer\s+(.+)$/i.exec(authHeader)
      const token = match?.[1]?.trim()
      if (!token) {
        return res.status(401).json({ error: 'Missing bearer token' })
      }

      const captureSessionId =
        req.get('x-capture-session-id') ||
        req.query.captureSessionId ||
        null
      const studyId = req.get('x-study-id') || req.query.studyId || null

      const contentType = String(req.get('content-type') || '').toLowerCase()
      const service = buildBrowserSignalCaptureServiceFromAdmin(admin)

      if (contentType.includes('application/json')) {
        const body =
          typeof req.body === 'object' && req.body
            ? req.body
            : JSON.parse(String(req.rawBody || req.body || '{}'))
        if (body.outcome === 'failed') {
          const result = await service.ingest({
            token,
            ndjson: null,
            outcome: 'failed',
            eventCount: Number.isFinite(body.eventCount)
              ? body.eventCount
              : null,
            reason: typeof body.reason === 'string' ? body.reason : null,
            captureSessionId,
            studyId,
          })
          return res.status(200).json(result)
        }
        return res.status(400).json({
          error: 'JSON body must declare outcome failed, or send NDJSON',
        })
      }

      const raw =
        req.rawBody != null
          ? Buffer.isBuffer(req.rawBody)
            ? req.rawBody.toString('utf8')
            : String(req.rawBody)
          : typeof req.body === 'string'
            ? req.body
            : ''

      const result = await service.ingest({
        token,
        ndjson: raw,
        outcome: 'completed',
        captureSessionId,
        studyId,
      })
      return res.status(200).json(result)
    } catch (err) {
      if (err instanceof AppError) {
        const status =
          err.code === 'unauthenticated' || err.code === 'permission-denied'
            ? 401
            : err.code === 'not-found'
              ? 404
              : err.code === 'invalid-argument'
                ? 400
                : err.code === 'failed-precondition'
                  ? 409
                  : 500
        return res.status(status).json({ error: err.message, code: err.code })
      }
      logger.error('ingestBrowserSignals failed', {
        message: err?.message,
      })
      return res.status(500).json({ error: 'Internal error' })
    }
  },
})
