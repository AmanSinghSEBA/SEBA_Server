/**
 * Augments the Wrangler-generated `Env` interface with runtime secrets
 * and optional pre-provisioned bindings (e.g., R2 `MEDIA_BUCKET` before
 * dashboard activation).
 */
interface Env {
  RAZORPAY_WEBHOOK_SECRET?: string
  MEDIA_BUCKET?: R2Bucket
  D1_MAX_BYTES?: string
  R2_MAX_BYTES?: string
  STORAGE_THRESHOLD_RATIO?: string
}
