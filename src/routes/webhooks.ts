import { Hono } from 'hono'
import { verifyHmacSha256 } from '../lib/crypto.js'
import { logError, logInfo } from '../lib/logger.js'

export const webhookRoutes = new Hono<{ Bindings: Env }>()

/**
 * Razorpay signed webhook endpoint scaffold.
 * Requires `RAZORPAY_WEBHOOK_SECRET` configured via `wrangler secret put`.
 */
webhookRoutes.post('/razorpay', async (c) => {
  const secret = c.env.RAZORPAY_WEBHOOK_SECRET
  const signature = c.req.header('x-razorpay-signature')

  if (!secret) {
    logError({ message: 'razorpay webhook secret not configured' })
    return c.json(
      {
        ok: false,
        error: {
          code: 'WEBHOOK_NOT_CONFIGURED',
          message: 'Webhook verification secret is not configured',
        },
      },
      503
    )
  }

  if (!signature) {
    return c.json(
      {
        ok: false,
        error: {
          code: 'MISSING_SIGNATURE',
          message: 'Missing x-razorpay-signature header',
        },
      },
      400
    )
  }

  const rawBody = await c.req.text()
  const isValid = await verifyHmacSha256(rawBody, signature, secret)
  if (!isValid) {
    logError({ message: 'invalid razorpay webhook signature' })
    return c.json(
      {
        ok: false,
        error: {
          code: 'INVALID_SIGNATURE',
          message: 'Webhook signature verification failed',
        },
      },
      401
    )
  }

  logInfo({ message: 'razorpay webhook verified', bytes: rawBody.length })
  return c.json({ ok: true, received: true })
})
