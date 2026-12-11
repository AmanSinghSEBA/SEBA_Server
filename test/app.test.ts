import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { verifyHmacSha256 } from '../src/lib/crypto.js'

const TEST_ENV: Env = {
  APP_NAME: 'SEBA StoreServer',
  ENVIRONMENT: 'production',
  CORS_ORIGINS:
    'http://localhost:5173,https://seba-webapp.pages.dev,https://*.seba-webapp.pages.dev',
}

describe('SEBA StoreServer', () => {
  const app = createApp()

  it('returns healthy status on GET /health', async () => {
    const res = await app.request('/health', {}, TEST_ENV)
    expect(res.status).toBe(200)
    const body = (await res.json()) as { ok: boolean; status: string }
    expect(body.ok).toBe(true)
    expect(body.status).toBe('healthy')
  })

  it('lists and filters catalog products', async () => {
    const allRes = await app.request('/api/v1/catalog/products', {}, TEST_ENV)
    expect(allRes.status).toBe(200)
    const allBody = (await allRes.json()) as {
      ok: boolean
      items: Array<{ id: string }>
    }
    expect(allBody.ok).toBe(true)
    expect(allBody.items.length).toBeGreaterThanOrEqual(8)

    const attarRes = await app.request(
      '/api/v1/catalog/products?category=attar',
      {},
      TEST_ENV
    )
    const attarBody = (await attarRes.json()) as {
      items: Array<{ id: string }>
    }
    expect(attarBody.items.some((item) => item.id === 'rollon-smoked-oud')).toBe(
      true
    )
  })

  it('computes authoritative server-side checkout quotes', async () => {
    const res = await app.request(
      '/api/v1/checkout/quote',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [{ productId: 'sovereign-oud', quantity: 1 }],
        }),
      },
      TEST_ENV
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
  })

  it('applies free shipping at ₹999 or above', async () => {
    const res = await app.request(
      '/api/v1/checkout/quote',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [{ productId: 'signature-duo-box', quantity: 1 }],
        }),
      },
      TEST_ENV
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      subtotalInr: number
      shippingInr: number
      totalInr: number
    }
    expect(body.subtotalInr).toBe(1399)
    expect(body.shippingInr).toBe(0)
    expect(body.totalInr).toBe(1399)
  })

  it('rejects invalid checkout requests with 400', async () => {
    const res = await app.request(
      '/api/v1/checkout/quote',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: [] }),
      },
      TEST_ENV
    )
    expect(res.status).toBe(400)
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
    const prodRes = await app.request(
      '/api/v1/catalog/products',
      { headers: { Origin: 'https://seba-webapp.pages.dev' } },
      TEST_ENV
    )
    expect(prodRes.headers.get('Access-Control-Allow-Origin')).toBe(
      'https://seba-webapp.pages.dev'
    )

    const previewRes = await app.request(
      '/api/v1/catalog/products',
      { headers: { Origin: 'https://feat-test.seba-webapp.pages.dev' } },
      TEST_ENV
    )
    expect(previewRes.headers.get('Access-Control-Allow-Origin')).toBe(
      'https://feat-test.seba-webapp.pages.dev'
    )

    const blockedRes = await app.request(
      '/api/v1/catalog/products',
      { headers: { Origin: 'https://evil-seba-webapp.pages.dev' } },
      TEST_ENV
    )
    expect(blockedRes.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })
})
