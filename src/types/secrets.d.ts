/**
 * Augments the Wrangler-generated `Env` interface with runtime secrets
 * and optional pre-provisioned bindings (e.g., R2 `MEDIA_BUCKET` before
 * dashboard activation).
 */
interface Env {
  RAZORPAY_WEBHOOK_SECRET?: string
  MEDIA_BUCKET?: R2Bucket
}
