import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logError, logInfo } from './lib/logger.js'
import { authRoutes } from './routes/auth.js'
import { catalogRoutes } from './routes/catalog.js'
import { checkoutRoutes } from './routes/checkout.js'
import { mediaRoutes } from './routes/media.js'
import { webhookRoutes } from './routes/webhooks.js'

function isOriginAllowed(
  origin: string,
  allowedPatterns: readonly string[]
): boolean {
  if (!origin) return false

  let parsedOrigin: URL
  try {
    parsedOrigin = new URL(origin)
  } catch {
    return false
  }

  for (const pattern of allowedPatterns) {
    if (pattern === origin) {
      return true
    }

    const wildcardMatch = /^(https?:)\/\/\*\.([^/]+)$/i.exec(pattern)
    if (wildcardMatch) {
      const [, scheme, baseHost] = wildcardMatch
      if (
        parsedOrigin.protocol === scheme.toLowerCase() &&
        parsedOrigin.hostname.endsWith(`.${baseHost.toLowerCase()}`) &&
        parsedOrigin.hostname.length > baseHost.length + 1
      ) {
        return true
      }
    }
  }

  return false
}

export function createApp() {
  const app = new Hono<{ Bindings: Env }>()

  app.use('*', async (c, next) => {
    const start = Date.now()
    await next()
    logInfo({
      message: 'request completed',
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      durationMs: Date.now() - start,
    })
  })

  app.use('/api/*', (c, next) => {
    const allowed = (c.env.CORS_ORIGINS ?? '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean)

    const middleware = cors({
      origin: (origin) => (isOriginAllowed(origin, allowed) ? origin : ''),
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
      credentials: true,
    })
    return middleware(c, next)
  })

  app.get('/', (c) => {
    return c.json({
      ok: true,
      service: c.env.APP_NAME ?? 'SEBA StoreServer',
      environment: c.env.ENVIRONMENT ?? 'development',
    })
  })

  app.get('/health', (c) => {
    return c.json({
      ok: true,
      status: 'healthy',
      service: c.env.APP_NAME ?? 'SEBA StoreServer',
      environment: c.env.ENVIRONMENT ?? 'development',
      timestamp: new Date().toISOString(),
    })
  })

  app.route('/api/v1/catalog', catalogRoutes)
  app.route('/api/v1/auth', authRoutes)
  app.route('/api/v1/checkout', checkoutRoutes)
  app.route('/api/v1/media', mediaRoutes)
  app.route('/api/v1/webhooks', webhookRoutes)

  app.notFound((c) => {
    return c.json(
      { ok: false, error: { code: 'NOT_FOUND', message: 'Route not found' } },
      404
    )
  })

  app.onError((err, c) => {
    logError({
      message: 'unhandled request error',
      method: c.req.method,
      path: c.req.path,
      error: err instanceof Error ? err.message : String(err),
    })
    return c.json(
      {
        ok: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An unexpected error occurred',
        },
      },
      500
    )
  })

  return app
}
