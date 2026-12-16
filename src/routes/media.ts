import { Hono } from 'hono'
import {
  buildStorageLimitErrorPayload,
  checkStorageQuota,
} from '../lib/storage-quota.js'

const MAX_IMAGE_BYTES = 5 * 1024 * 1024

const MIME_TO_EXT: Record<string, string> = {
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/jpeg': 'jpg',
  'image/png': 'png',
}

function extractMediaKey(path: string): string {
  const prefix = '/api/v1/media/'
  const rawKey = path.startsWith(prefix) ? path.slice(prefix.length) : ''
  const decoded = decodeURIComponent(rawKey).replace(/^\/+/, '')
  if (!decoded || decoded.includes('..')) {
    return ''
  }
  return decoded
}

function r2UnavailableResponse() {
  return {
    ok: false,
    error: {
      code: 'R2_NOT_CONFIGURED',
      message:
        'R2 MEDIA_BUCKET binding is not configured yet. Enable R2 in Cloudflare Dashboard and add bucket seba-media.',
    },
  }
}

export const mediaRoutes = new Hono<{ Bindings: Env }>()

mediaRoutes.post('/upload', async (c) => {
  const bucket = c.env.MEDIA_BUCKET
  if (!bucket) {
    return c.json(r2UnavailableResponse(), 503)
  }

  const formData = await c.req.formData()
  const fileEntry = formData.get('file')
  const productIdEntry = formData.get('productId')

  if (!(fileEntry instanceof File)) {
    return c.json(
      {
        ok: false,
        error: {
          code: 'INVALID_FILE',
          message: 'Multipart form field "file" is required',
        },
      },
      400
    )
  }

  const ext = MIME_TO_EXT[fileEntry.type]
  if (!ext) {
    return c.json(
      {
        ok: false,
        error: {
          code: 'UNSUPPORTED_MEDIA_TYPE',
          message: 'Only WebP, AVIF, JPEG, and PNG images are supported',
        },
      },
      415
    )
  }

  if (fileEntry.size === 0 || fileEntry.size > MAX_IMAGE_BYTES) {
    return c.json(
      {
        ok: false,
        error: {
          code: 'FILE_TOO_LARGE',
          message: 'Image size must be between 1 byte and 5 MB',
        },
      },
      400
    )
  }

  const quota = await checkStorageQuota(c.env, fileEntry.size)
  if (!quota.allowed) {
    return c.json(
      buildStorageLimitErrorPayload(
        quota,
        'Cannot upload media until storage usage drops below 90%.'
      ),
      507
    )
  }

  const folder =
    typeof productIdEntry === 'string' && /^[a-z0-9-]+$/.test(productIdEntry)
      ? productIdEntry
      : 'general'
  const key = `products/${folder}/${crypto.randomUUID()}.${ext}`

  await bucket.put(key, fileEntry.stream(), {
    httpMetadata: {
      contentType: fileEntry.type,
    },
  })

  return c.json(
    {
      ok: true,
      key,
      url: `/api/v1/media/${key}`,
      contentType: fileEntry.type,
      size: fileEntry.size,
    },
    201
  )
})

mediaRoutes.get('/*', async (c) => {
  const bucket = c.env.MEDIA_BUCKET
  if (!bucket) {
    return c.json(r2UnavailableResponse(), 503)
  }

  const key = extractMediaKey(c.req.path)
  if (!key) {
    return c.json(
      { ok: false, error: { code: 'INVALID_KEY', message: 'Invalid media key' } },
      400
    )
  }

  const object = await bucket.get(key)
  if (!object) {
    return c.json(
      { ok: false, error: { code: 'NOT_FOUND', message: 'Media object not found' } },
      404
    )
  }

  const headers = new Headers()
  object.writeHttpMetadata(headers)
  if (!headers.has('content-type') && object.httpMetadata?.contentType) {
    headers.set('content-type', object.httpMetadata.contentType)
  }
  headers.set('x-content-type-options', 'nosniff')
  headers.set('etag', object.httpEtag)
  headers.set('cache-control', 'public, max-age=31536000, immutable')

  return new Response(object.body, { headers })
})

mediaRoutes.delete('/*', async (c) => {
  const bucket = c.env.MEDIA_BUCKET
  if (!bucket) {
    return c.json(r2UnavailableResponse(), 503)
  }

  const key = extractMediaKey(c.req.path)
  if (!key) {
    return c.json(
      { ok: false, error: { code: 'INVALID_KEY', message: 'Invalid media key' } },
      400
    )
  }

  await bucket.delete(key)
  return c.json({ ok: true, deletedKey: key })
})
