import { zValidator } from '@hono/zod-validator'
import { Hono } from 'hono'
import { z } from 'zod'
import { CATALOG_PRODUCTS, OLFACTORY_NOTES } from '../data/catalog.js'

const listQuerySchema = z.object({
  category: z.enum(['him', 'her', 'attar']).optional(),
  format: z.enum(['edp', 'extrait', 'attar', 'gift-box']).optional(),
  q: z.string().trim().max(80).optional(),
})

export const catalogRoutes = new Hono<{ Bindings: Env }>()

catalogRoutes.get('/products', zValidator('query', listQuerySchema), (c) => {
  const { category, format, q } = c.req.valid('query')
  const search = q?.toLowerCase()

  const items = CATALOG_PRODUCTS.filter((item) => {
    if (category && !item.categories.includes(category)) return false
    if (format && item.format !== format) return false
    if (
      search &&
      !item.title.toLowerCase().includes(search) &&
      !item.notes.toLowerCase().includes(search)
    ) {
      return false
    }
    return true
  })

  return c.json({ ok: true, items, total: items.length })
})

catalogRoutes.get('/products/:id', (c) => {
  const id = c.req.param('id')
  const product = CATALOG_PRODUCTS.find((item) => item.id === id)
  if (!product) {
    return c.json(
      { ok: false, error: { code: 'NOT_FOUND', message: 'Product not found' } },
      404
    )
  }
  return c.json({ ok: true, item: product })
})

catalogRoutes.get('/notes', (c) => {
  return c.json({ ok: true, items: OLFACTORY_NOTES })
})
