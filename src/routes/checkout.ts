import { zValidator } from '@hono/zod-validator'
import { Hono } from 'hono'
import { z } from 'zod'
import { getProductsByIds } from '../db/products.js'

const FREE_SHIPPING_THRESHOLD_INR = 999
const STANDARD_SHIPPING_FEE_INR = 79

const checkoutQuoteSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().min(1).max(20),
      })
    )
    .min(1)
    .max(25),
})

export const checkoutRoutes = new Hono<{ Bindings: Env }>()

/**
 * Authoritative server-side order quote calculation backed by D1.
 * Never trusts client-supplied prices.
 */
checkoutRoutes.post(
  '/quote',
  zValidator('json', checkoutQuoteSchema),
  async (c) => {
    const { items } = c.req.valid('json')
    const productsById = await getProductsByIds(
      c.env.DB,
      items.map((item) => item.productId)
    )

    let subtotalInr = 0
    const lineItems: Array<{
      productId: string
      title: string
      quantity: number
      unitPriceInr: number
      lineTotalInr: number
    }> = []

    for (const item of items) {
      const product = productsById.get(item.productId)
      if (!product) {
        return c.json(
          {
            ok: false,
            error: {
              code: 'INVALID_PRODUCT',
              message: `Unknown product: ${item.productId}`,
            },
          },
          400
        )
      }
      if (!product.inStock) {
        return c.json(
          {
            ok: false,
            error: {
              code: 'OUT_OF_STOCK',
              message: `${product.title} is currently out of stock`,
            },
          },
          409
        )
      }

      const lineTotalInr = product.priceInr * item.quantity
      subtotalInr += lineTotalInr
      lineItems.push({
        productId: product.id,
        title: product.title,
        quantity: item.quantity,
        unitPriceInr: product.priceInr,
        lineTotalInr,
      })
    }

    const shippingInr =
      subtotalInr >= FREE_SHIPPING_THRESHOLD_INR ? 0 : STANDARD_SHIPPING_FEE_INR
    const totalInr = subtotalInr + shippingInr

    return c.json({
      ok: true,
      currency: 'INR',
      lineItems,
      subtotalInr,
      shippingInr,
      totalInr,
      freeShippingThresholdInr: FREE_SHIPPING_THRESHOLD_INR,
    })
  }
)
