import { Hono } from 'hono'

export const authRoutes = new Hono<{ Bindings: Env }>()

/**
 * Placeholder mount point for Better Auth + Google OAuth (D1-backed).
 * Replace with `auth.handler(c.req.raw)` once D1 database bindings and
 * Better Auth secrets are provisioned.
 */
authRoutes.get('/status', (c) => {
  return c.json({
    ok: true,
    provider: 'better-auth',
    socialProviders: ['google'],
    configured: false,
  })
})
