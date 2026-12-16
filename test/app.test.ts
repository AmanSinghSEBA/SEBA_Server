import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { CATALOG_PRODUCTS } from '../src/data/catalog.js'
import { verifyHmacSha256 } from '../src/lib/crypto.js'
import { createMockD1, createMockR2 } from './helpers/mock-bindings.js'

function createTestEnv(withR2 = true): Env & {
  __r2?: ReturnType<typeof createMockR2>
} {
  const r2 = withR2 ? createMockR2() : undefined
  return {
    APP_NAME: 'SEBA StoreServer',
    ENVIRONMENT: 'production',
    CORS_ORIGINS:
      'http://localhost:5173,https://seba-webapp.pages.dev,https://*.seba-webapp.pages.dev',
    DB: createMockD1(CATALOG_PRODUCTS),
    MEDIA_BUCKET: r2,
    __r2: r2,
  }
}

describe('SEBA StoreServer (D1 + R2 + CRUD)', () => {
  const app = createApp()

  it('returns healthy status on GET /health', async () => {
    const res = await app.request('/health', {}, createTestEnv())
    expect(res.status).toBe(200)
    const body = (await res.json()) as { ok: boolean; status: string }
    expect(body.ok).toBe(true)
    expect(body.status).toBe('healthy')
  })

  it('lists and filters catalog products from D1', async () => {
    const env = createTestEnv()
    const allRes = await app.request('/api/v1/catalog/products', {}, env)
    expect(allRes.status).toBe(200)
    const allBody = (await allRes.json()) as {
      ok: boolean
      items: Array<{ id: string }>
    }
    expect(allBody.ok).toBe(true)
    expect(allBody.items.length).toBeGreaterThanOrEqual(9)

    const attarRes = await app.request(
      '/api/v1/catalog/products?category=attar&q=oud',
      {},
      env
    )
    const attarBody = (await attarRes.json()) as {
      items: Array<{ id: string }>
    }
    expect(attarBody.items.map((item) => item.id)).toEqual([
      'rollon-smoked-oud',
    ])
  })

  it('supports full product CRUD lifecycle (POST -> GET -> PATCH -> DELETE)', async () => {
    const env = createTestEnv()

    // Create
    const createRes = await app.request(
      '/api/v1/catalog/products',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'midnight-vetiver',
          title: 'Midnight Vetiver',
          format: 'extrait',
          concentrationTag: '30% EXTRAIT · 100ML',
          notes: 'Smoked Vetiver · Black Pepper · Cedar',
          priceInr: 999,
          mrpInr: 1699,
          categories: ['him'],
          inStock: true,
        }),
      },
      env
    )
    expect(createRes.status).toBe(201)

    // Duplicate ID returns 409
    const dupRes = await app.request(
      '/api/v1/catalog/products',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'midnight-vetiver',
          title: 'Midnight Vetiver',
          format: 'extrait',
          concentrationTag: '30% EXTRAIT · 100ML',
          notes: 'Smoked Vetiver · Black Pepper · Cedar',
          priceInr: 999,
          mrpInr: 1699,
          categories: ['him'],
          inStock: true,
        }),
      },
      env
    )
    expect(dupRes.status).toBe(409)

    // Read single
    const getRes = await app.request(
      '/api/v1/catalog/products/midnight-vetiver',
      {},
      env
    )
    expect(getRes.status).toBe(200)
    const getBody = (await getRes.json()) as { item: { priceInr: number } }
    expect(getBody.item.priceInr).toBe(999)

    // Update partial
    const patchRes = await app.request(
      '/api/v1/catalog/products/midnight-vetiver',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ priceInr: 949, inStock: false }),
      },
      env
    )
    expect(patchRes.status).toBe(200)
    const patchBody = (await patchRes.json()) as {
      item: { priceInr: number; inStock: boolean }
    }
    expect(patchBody.item.priceInr).toBe(949)
    expect(patchBody.item.inStock).toBe(false)

    // Delete
    const deleteRes = await app.request(
      '/api/v1/catalog/products/midnight-vetiver',
      { method: 'DELETE' },
      env
    )
    expect(deleteRes.status).toBe(200)

    // Confirm 404 after delete
    const missingRes = await app.request(
      '/api/v1/catalog/products/midnight-vetiver',
      {},
      env
    )
    expect(missingRes.status).toBe(404)
  })

  it('computes authoritative server-side checkout quotes from D1', async () => {
    const env = createTestEnv()
    const res = await app.request(
      '/api/v1/checkout/quote',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [{ productId: 'sovereign-oud', quantity: 1 }],
        }),
      },
      env
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      subtotalInr: number
      shippingInr: number
      totalInr: number
    }
    expect(body.subtotalInr).toBe(899)
    expect(body.shippingInr).toBe(79)
    expect(body.totalInr).toBe(978)

    const freeShipRes = await app.request(
      '/api/v1/checkout/quote',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [{ productId: 'signature-duo-box', quantity: 1 }],
        }),
      },
      env
    )
    expect(freeShipRes.status).toBe(200)
    const freeBody = (await freeShipRes.json()) as {
      shippingInr: number
      totalInr: number
    }
    expect(freeBody.shippingInr).toBe(0)
    expect(freeBody.totalInr).toBe(1399)
  })

  it('uploads, serves, and deletes product media in R2', async () => {
    const env = createTestEnv(true)
    const form = new FormData()
    form.append('productId', 'sovereign-oud')
    form.append(
      'file',
      new File([new Uint8Array([1, 2, 3, 4])], 'oud.jpg', {
        type: 'image/jpeg',
      })
    )

    const uploadRes = await app.request(
      '/api/v1/media/upload',
      { method: 'POST', body: form },
      env
    )
    expect(uploadRes.status).toBe(201)
    const uploaded = (await uploadRes.json()) as { key: string; url: string }
    expect(uploaded.key).toMatch(/^products\/sovereign-oud\/.+\.jpg$/)

    const fetchRes = await app.request(uploaded.url, {}, env)
    expect(fetchRes.status).toBe(200)
    expect(fetchRes.headers.get('content-type')).toBe('image/jpeg')
    expect(fetchRes.headers.get('x-content-type-options')).toBe('nosniff')

    const avifForm = new FormData()
    avifForm.append('productId', 'sovereign-oud')
    avifForm.append(
      'file',
      new File([new Uint8Array([5, 6, 7, 8])], 'oud.avif', {
        type: 'image/avif',
      })
    )
    const avifUploadRes = await app.request(
      '/api/v1/media/upload',
      { method: 'POST', body: avifForm },
      env
    )
    expect(avifUploadRes.status).toBe(201)
    const avifUploaded = (await avifUploadRes.json()) as { key: string; url: string }
    expect(avifUploaded.key).toMatch(/^products\/sovereign-oud\/.+\.avif$/)

    const delAvifRes = await app.request(
      avifUploaded.url,
      { method: 'DELETE' },
      env
    )
    expect(delAvifRes.status).toBe(200)

    const delRes = await app.request(
      uploaded.url,
      { method: 'DELETE' },
      env
    )
    expect(delRes.status).toBe(200)
    expect(env.__r2?.keys()).toHaveLength(0)
  })

  it('returns 503 for media routes when R2 binding is not configured', async () => {
    const env = createTestEnv(false)
    const res = await app.request('/api/v1/media/products/test.jpg', {}, env)
    expect(res.status).toBe(503)
  })

  it('verifies HMAC-SHA256 webhook signatures cleanly', async () => {
    const payload = '{"event":"payment.captured"}'
    const secret = 'test_webhook_secret'
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    )
    const sigBuf = await crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode(payload)
    )
    const validSig = Array.from(new Uint8Array(sigBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')

    expect(await verifyHmacSha256(payload, validSig, secret)).toBe(true)
    expect(await verifyHmacSha256(payload, 'deadbeef', secret)).toBe(false)
  })

  it('allows production and wildcard Pages preview origins in CORS', async () => {
    const env = createTestEnv()
    const prodRes = await app.request(
      '/api/v1/catalog/products',
      { headers: { Origin: 'https://seba-webapp.pages.dev' } },
      env
    )
    expect(prodRes.headers.get('Access-Control-Allow-Origin')).toBe(
      'https://seba-webapp.pages.dev'
    )

    const previewRes = await app.request(
      '/api/v1/catalog/products',
      { headers: { Origin: 'https://feat-test.seba-webapp.pages.dev' } },
      env
    )
    expect(previewRes.headers.get('Access-Control-Allow-Origin')).toBe(
      'https://feat-test.seba-webapp.pages.dev'
    )

    const blockedRes = await app.request(
      '/api/v1/catalog/products',
      { headers: { Origin: 'https://evil-seba-webapp.pages.dev' } },
      env
    )
    expect(blockedRes.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })

  it('reports D1 and R2 storage quota status on GET /api/v1/catalog/storage', async () => {
    const env = createTestEnv(true)
    const res = await app.request('/api/v1/catalog/storage', {}, env)
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      ok: boolean
      allowed: boolean
      thresholdRatio: number
      d1: { usedBytes: number; maxBytes: number; limitReached: boolean }
      r2: { configured: boolean; usedBytes: number; limitReached: boolean }
    }
    expect(body.ok).toBe(true)
    expect(body.allowed).toBe(true)
    expect(body.thresholdRatio).toBe(0.9)
    expect(body.d1.usedBytes).toBeGreaterThan(0)
    expect(body.d1.maxBytes).toBe(500_000_000)
    expect(body.d1.limitReached).toBe(false)
    expect(body.r2.configured).toBe(true)
    expect(body.r2.limitReached).toBe(false)
  })

  it('blocks creating products with 507 when D1 reaches 90% free limit while still allowing deletes', async () => {
    const env: Env = {
      ...createTestEnv(true),
      DB: createMockD1(CATALOG_PRODUCTS, { simulatedSizeBytes: 450_000_000 }),
      D1_MAX_BYTES: '500000000',
    }

    const createRes = await app.request(
      '/api/v1/catalog/products',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'blocked-d1-oud',
          title: 'Blocked D1 Oud',
          format: 'extrait',
          concentrationTag: '30% EXTRAIT · 100ML',
          notes: 'Oud · Saffron',
          priceInr: 999,
          mrpInr: 1599,
          categories: ['him'],
          inStock: true,
        }),
      },
      env
    )
    expect(createRes.status).toBe(507)
    const errBody = (await createRes.json()) as {
      ok: boolean
      error: { code: string; message: string }
    }
    expect(errBody.ok).toBe(false)
    expect(errBody.error.code).toBe('STORAGE_LIMIT_REACHED')
    expect(errBody.error.message).toContain('D1 storage reached')

    const delRes = await app.request(
      '/api/v1/catalog/products/sovereign-oud',
      { method: 'DELETE' },
      env
    )
    expect(delRes.status).toBe(200)
  })

  it('blocks creating products and uploading media when R2 reaches 90% free limit', async () => {
    const baseEnv = createTestEnv(true)
    const r2 = baseEnv.__r2!
    await r2.put('products/existing/large.webp', new Uint8Array(950), {
      httpMetadata: { contentType: 'image/webp' },
    })

    const env: Env = {
      ...baseEnv,
      R2_MAX_BYTES: '1000',
    }

    const createRes = await app.request(
      '/api/v1/catalog/products',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'blocked-r2-oud',
          title: 'Blocked R2 Oud',
          format: 'edp',
          concentrationTag: '25% EDP · 100ML',
          notes: 'Rose · Musk',
          priceInr: 799,
          mrpInr: 1299,
          categories: ['her'],
          inStock: true,
        }),
      },
      env
    )
    expect(createRes.status).toBe(507)
    const createErr = (await createRes.json()) as {
      error: { code: string; message: string }
    }
    expect(createErr.error.code).toBe('STORAGE_LIMIT_REACHED')
    expect(createErr.error.message).toContain('R2 storage reached')

    // Even if current R2 usage is below 90% (850/1000 = 85%), an upload pushing it >= 90% is rejected
    await r2.delete('products/existing/large.webp')
    await r2.put('products/existing/small.webp', new Uint8Array(850), {
      httpMetadata: { contentType: 'image/webp' },
    })

    const uploadForm = new FormData()
    uploadForm.append('productId', 'blocked-r2-oud')
    uploadForm.append(
      'file',
      new File([new Uint8Array(60)], 'extra.webp', { type: 'image/webp' })
    )

    const uploadRes = await app.request(
      '/api/v1/media/upload',
      { method: 'POST', body: uploadForm },
      env
    )
    expect(uploadRes.status).toBe(507)
    const uploadErr = (await uploadRes.json()) as {
      error: { code: string }
    }
    expect(uploadErr.error.code).toBe('STORAGE_LIMIT_REACHED')
  })
})
