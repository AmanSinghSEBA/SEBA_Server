/**
 * Augments the Wrangler-generated `Env` interface with runtime secrets
 * managed via `.dev.vars` locally and `wrangler secret put` in production.
 */
interface Env {
  RAZORPAY_WEBHOOK_SECRET?: string
}
