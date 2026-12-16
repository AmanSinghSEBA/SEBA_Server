import { zValidator } from '@hono/zod-validator'
import { Hono } from 'hono'
import { z } from 'zod'
import { OLFACTORY_NOTES } from '../data/catalog.js'
import {
  buildStorageLimitErrorPayload,
  checkStorageQuota,
} from '../lib/storage-quota.js'
import {
  createProduct,
  deleteProduct,
  getProductById,
  listProducts,
  updateProduct,
} from '../db/products.js'

const formatEnum = z.enum(['edp', 'extrait', 'attar', 'gift-box'])
const categoryEnum = z.enum(['him', 'her', 'attar'])

const listQuerySchema = z.object({
  category: categoryEnum.optional(),
  format: formatEnum.optional(),
  q: z.string().trim().max(80).optional(),
  inStock: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
})

const createProductSchema = z.object({
  id: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9-]+$/, 'ID must contain lowercase letters, numbers, and hyphens only'),
  title: z.string().trim().min(2).max(120),
  format: formatEnum,
  concentrationTag: z.string().trim().min(2).max(80),
  notes: z.string().trim().min(2).max(200),
  priceInr: z.number().int().min(1).max(500_000),
  mrpInr: z.number().int().min(1).max(500_000),
  categories: z.array(categoryEnum).min(1).max(3),
  inStock: z.boolean().default(true),
  imageKey: z.string().trim().min(1).max(255).nullable().optional(),
})

const updateProductSchema = createProductSchema
  .omit({ id: true })
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  })

export const catalogRoutes = new Hono<{ Bindings: Env }>()

catalogRoutes.get(
  '/products',
  zValidator('query', listQuerySchema),
  async (c) => {
    const filters = c.req.valid('query')
    const items = await listProducts(c.env.DB, filters)
    return c.json({ ok: true, items, total: items.length })
  }
)

catalogRoutes.get('/products/:id', async (c) => {
  const id = c.req.param('id')
  const product = await getProductById(c.env.DB, id)
  if (!product) {
    return c.json(
      { ok: false, error: { code: 'NOT_FOUND', message: 'Product not found' } },
      404
    )
  }
  return c.json({ ok: true, item: product })
})

catalogRoutes.get('/storage', async (c) => {
  const quota = await checkStorageQuota(c.env)
  return c.json({ ok: true, ...quota })
})

catalogRoutes.post(
  '/products',
  zValidator('json', createProductSchema),
  async (c) => {
    const quota = await checkStorageQuota(c.env)
    if (!quota.allowed) {
      return c.json(
        buildStorageLimitErrorPayload(
          quota,
          'Cannot create new product until storage usage drops below 90%.'
        ),
        507
      )
    }

    const input = c.req.valid('json')
    const existing = await getProductById(c.env.DB, input.id)
    if (existing) {
      return c.json(
        {
          ok: false,
          error: {
            code: 'CONFLICT',
            message: `Product '${input.id}' already exists`,
          },
        },
        409
      )
    }

    const item = await createProduct(c.env.DB, input)
    return c.json({ ok: true, item }, 201)
  }
)

catalogRoutes.patch(
  '/products/:id',
  zValidator('json', updateProductSchema),
  async (c) => {
    const id = c.req.param('id')
    const patch = c.req.valid('json')
    const existing = await getProductById(c.env.DB, id)
    if (!existing) {
      return c.json(
        { ok: false, error: { code: 'NOT_FOUND', message: 'Product not found' } },
        404
      )
    }

    const item = await updateProduct(c.env.DB, id, patch)
    if (!item) {
      return c.json(
        { ok: false, error: { code: 'NOT_FOUND', message: 'Product not found' } },
        404
      )
    }

    if (
      patch.imageKey !== undefined &&
      existing.imageKey &&
      existing.imageKey !== item.imageKey &&
      c.env.MEDIA_BUCKET
    ) {
      await c.env.MEDIA_BUCKET.delete(existing.imageKey)
    }

    return c.json({ ok: true, item })
  }
)

catalogRoutes.delete('/products/:id', async (c) => {
  const id = c.req.param('id')
  const deleted = await deleteProduct(c.env.DB, id)
  if (!deleted) {
    return c.json(
      { ok: false, error: { code: 'NOT_FOUND', message: 'Product not found' } },
      404
    )
  }

  if (deleted.imageKey && c.env.MEDIA_BUCKET) {
    await c.env.MEDIA_BUCKET.delete(deleted.imageKey)
  }

  return c.json({ ok: true, deletedId: deleted.id })
})

catalogRoutes.get('/notes', (c) => {
  return c.json({ ok: true, items: OLFACTORY_NOTES })
})
