const encoder = new TextEncoder()

/**
 * Constant-time byte array comparison using Web Crypto subtle.timingSafeEqual
 * (supported in Cloudflare Workers with nodejs_compat / modern Workers runtime).
 */
export function constantTimeEqualHex(a: string, b: string): boolean {
  const normalizedA = a.trim().toLowerCase()
  const normalizedB = b.trim().toLowerCase()
  if (normalizedA.length !== normalizedB.length) {
    return false
  }

  const bytesA = encoder.encode(normalizedA)
  const bytesB = encoder.encode(normalizedB)

  if (typeof crypto.subtle.timingSafeEqual === 'function') {
    return crypto.subtle.timingSafeEqual(bytesA, bytesB)
  }

  let diff = 0
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i]
  }
  return diff === 0
}

/**
 * Verifies an HMAC-SHA256 signature header against a raw request payload.
 */
export async function verifyHmacSha256(
  payload: string,
  signatureHex: string,
  secret: string
): Promise<boolean> {
  if (!payload || !signatureHex || !secret) {
    return false
  }

  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )

  const signatureBuffer = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(payload)
  )

  const expectedHex = Array.from(new Uint8Array(signatureBuffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')

  return constantTimeEqualHex(expectedHex, signatureHex)
}
