import { logError } from './logger.js'

/**
 * Cloudflare Free Tier storage ceilings:
 * - D1 Workers Free plan: 500 MB per database (500,000,000 bytes conservative limit)
 * - R2 Free tier: 10 GB-month standard storage (10,000,000,000 bytes conservative limit)
 */
export const DEFAULT_D1_MAX_BYTES = 500_000_000
export const DEFAULT_R2_MAX_BYTES = 10_000_000_000
export const DEFAULT_STORAGE_THRESHOLD_RATIO = 0.9

export interface ServiceStorageUsage {
  configured: boolean
  usedBytes: number
  projectedBytes: number
  maxBytes: number
  thresholdBytes: number
  usedPercent: number
  projectedPercent: number
  limitReached: boolean
  objectCount?: number
}

export interface StorageQuotaStatus {
  allowed: boolean
  thresholdRatio: number
  blockedReasons: string[]
  d1: ServiceStorageUsage
  r2: ServiceStorageUsage
}

function parsePositiveNumber(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function parseRatio(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 1 ? parsed : fallback
}

function roundPercent(bytes: number, maxBytes: number): number {
  if (maxBytes <= 0) return 100
  return Math.round((bytes / maxBytes) * 10_000) / 100
}

function buildServiceUsage(
  configured: boolean,
  usedBytes: number,
  pendingBytes: number,
  maxBytes: number,
  thresholdRatio: number,
  objectCount?: number
): ServiceStorageUsage {
  const projectedBytes = usedBytes + Math.max(0, pendingBytes)
  const thresholdBytes = Math.floor(maxBytes * thresholdRatio)
  const limitReached = configured && projectedBytes >= thresholdBytes

  return {
    configured,
    usedBytes,
    projectedBytes,
    maxBytes,
    thresholdBytes,
    usedPercent: roundPercent(usedBytes, maxBytes),
    projectedPercent: roundPercent(projectedBytes, maxBytes),
    limitReached,
    ...(typeof objectCount === 'number' ? { objectCount } : {}),
  }
}

async function getD1UsedBytes(db: D1Database): Promise<number> {
  const probe = await db.prepare('SELECT 1 AS ok').run()
  const sizeAfter = probe.meta?.size_after
  return typeof sizeAfter === 'number' && Number.isFinite(sizeAfter)
    ? Math.max(0, sizeAfter)
    : 0
}

async function getR2UsedStats(
  bucket: R2Bucket | undefined
): Promise<{ configured: boolean; usedBytes: number; objectCount: number }> {
  if (!bucket) {
    return { configured: false, usedBytes: 0, objectCount: 0 }
  }

  let usedBytes = 0
  let objectCount = 0
  let cursor: string | undefined

  do {
    const page = await bucket.list({ cursor, limit: 1000 })
    for (const obj of page.objects) {
      usedBytes += obj.size
      objectCount += 1
    }
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)

  return { configured: true, usedBytes, objectCount }
}

/**
 * Checks live Cloudflare D1 and R2 storage utilization against the configured
 * threshold (defaults to 90% of Cloudflare free tier limits).
 */
export async function checkStorageQuota(
  env: Env,
  pendingR2Bytes = 0
): Promise<StorageQuotaStatus> {
  const thresholdRatio = parseRatio(
    env.STORAGE_THRESHOLD_RATIO,
    DEFAULT_STORAGE_THRESHOLD_RATIO
  )
  const d1MaxBytes = parsePositiveNumber(env.D1_MAX_BYTES, DEFAULT_D1_MAX_BYTES)
  const r2MaxBytes = parsePositiveNumber(env.R2_MAX_BYTES, DEFAULT_R2_MAX_BYTES)

  const [d1UsedBytes, r2Stats] = await Promise.all([
    getD1UsedBytes(env.DB),
    getR2UsedStats(env.MEDIA_BUCKET),
  ])

  const d1 = buildServiceUsage(true, d1UsedBytes, 0, d1MaxBytes, thresholdRatio)
  const r2 = buildServiceUsage(
    r2Stats.configured,
    r2Stats.usedBytes,
    pendingR2Bytes,
    r2MaxBytes,
    thresholdRatio,
    r2Stats.objectCount
  )

  const thresholdPct = Math.round(thresholdRatio * 100)
  const blockedReasons: string[] = []

  if (d1.limitReached) {
    blockedReasons.push(
      `D1 storage reached ${d1.usedPercent}% (${d1.usedBytes} / ${d1.maxBytes} bytes, limit ${thresholdPct}%)`
    )
  }

  if (r2.limitReached) {
    blockedReasons.push(
      `R2 storage reached ${r2.projectedPercent}% (${r2.projectedBytes} / ${r2.maxBytes} bytes, limit ${thresholdPct}%)`
    )
  }

  const allowed = blockedReasons.length === 0
  if (!allowed) {
    logError({
      message: 'storage quota limit reached',
      blockedReasons,
      d1UsedBytes: d1.usedBytes,
      r2ProjectedBytes: r2.projectedBytes,
    })
  }

  return {
    allowed,
    thresholdRatio,
    blockedReasons,
    d1,
    r2,
  }
}

export function buildStorageLimitErrorPayload(
  status: StorageQuotaStatus,
  actionDescription: string
) {
  return {
    ok: false as const,
    error: {
      code: 'STORAGE_LIMIT_REACHED' as const,
      message: `Free-tier storage safety limit (90%) reached: ${status.blockedReasons.join('; ')}. ${actionDescription}`,
      details: {
        thresholdRatio: status.thresholdRatio,
        d1: status.d1,
        r2: status.r2,
      },
    },
  }
}
