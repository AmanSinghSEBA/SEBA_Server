import type { FragranceCategory, FragranceFormat } from '../data/catalog.js'

export interface ProductRecord {
  id: string
  title: string
  format: FragranceFormat
  concentrationTag: string
  notes: string
  priceInr: number
  mrpInr: number
  categories: readonly FragranceCategory[]
  inStock: boolean
  imageKey: string | null
  createdAt: string
  updatedAt: string
}

interface ProductRow {
  id: string
  title: string
  format: FragranceFormat
  concentration_tag: string
  notes: string
  price_inr: number
  mrp_inr: number
  categories: string
  in_stock: number
  image_key: string | null
  created_at: string
  updated_at: string
}

export interface ListProductsFilter {
  category?: FragranceCategory
  format?: FragranceFormat
  q?: string
  inStock?: boolean
}

export interface CreateProductInput {
  id: string
  title: string
  format: FragranceFormat
  concentrationTag: string
  notes: string
  priceInr: number
  mrpInr: number
  categories: readonly FragranceCategory[]
  inStock: boolean
  imageKey?: string | null
}

export type UpdateProductInput = Partial<Omit<CreateProductInput, 'id'>>

function parseCategories(raw: string): readonly FragranceCategory[] {
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item): item is FragranceCategory =>
          item === 'him' || item === 'her' || item === 'attar'
      )
    }
  } catch {
    // Fall back to empty array for malformed legacy rows
  }
  return []
}

function mapRow(row: ProductRow): ProductRecord {
  return {
    id: row.id,
    title: row.title,
    format: row.format,
    concentrationTag: row.concentration_tag,
    notes: row.notes,
    priceInr: row.price_inr,
    mrpInr: row.mrp_inr,
    categories: parseCategories(row.categories),
    inStock: row.in_stock === 1,
    imageKey: row.image_key,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export async function listProducts(
  db: D1Database,
  filter: ListProductsFilter = {}
): Promise<ProductRecord[]> {
  const clauses: string[] = []
  const params: Array<string | number> = []

  if (filter.format) {
    clauses.push('format = ?')
    params.push(filter.format)
  }

  if (typeof filter.inStock === 'boolean') {
    clauses.push('in_stock = ?')
    params.push(filter.inStock ? 1 : 0)
  }

  if (filter.q) {
    clauses.push('(LOWER(title) LIKE ? OR LOWER(notes) LIKE ?)')
    const pattern = `%${filter.q.toLowerCase()}%`
    params.push(pattern, pattern)
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : ''
  const sql = `SELECT id, title, format, concentration_tag, notes, price_inr, mrp_inr, categories, in_stock, image_key, created_at, updated_at FROM products ${where} ORDER BY created_at ASC, id ASC`

  const stmt = db.prepare(sql)
  const result =
    params.length > 0
      ? await stmt.bind(...params).all<ProductRow>()
      : await stmt.all<ProductRow>()

  const rows = (result.results ?? []).map(mapRow)
  if (!filter.category) {
    return rows
  }
  const targetCategory = filter.category
  return rows.filter((row) => row.categories.includes(targetCategory))
}

export async function getProductById(
  db: D1Database,
  id: string
): Promise<ProductRecord | null> {
  const row = await db
    .prepare(
      'SELECT id, title, format, concentration_tag, notes, price_inr, mrp_inr, categories, in_stock, image_key, created_at, updated_at FROM products WHERE id = ?'
    )
    .bind(id)
    .first<ProductRow>()

  return row ? mapRow(row) : null
}

export async function getProductsByIds(
  db: D1Database,
  ids: readonly string[]
): Promise<Map<string, ProductRecord>> {
  const map = new Map<string, ProductRecord>()
  if (ids.length === 0) return map

  const uniqueIds = [...new Set(ids)]
  const placeholders = uniqueIds.map(() => '?').join(', ')
  const result = await db
    .prepare(
      `SELECT id, title, format, concentration_tag, notes, price_inr, mrp_inr, categories, in_stock, image_key, created_at, updated_at FROM products WHERE id IN (${placeholders})`
    )
    .bind(...uniqueIds)
    .all<ProductRow>()

  for (const row of result.results ?? []) {
    const mapped = mapRow(row)
    map.set(mapped.id, mapped)
  }
  return map
}

export async function createProduct(
  db: D1Database,
  input: CreateProductInput
): Promise<ProductRecord> {
  const now = new Date().toISOString()
  await db
    .prepare(
      `INSERT INTO products (id, title, format, concentration_tag, notes, price_inr, mrp_inr, categories, in_stock, image_key, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      input.id,
      input.title,
      input.format,
      input.concentrationTag,
      input.notes,
      input.priceInr,
      input.mrpInr,
      JSON.stringify(input.categories),
      input.inStock ? 1 : 0,
      input.imageKey ?? null,
      now,
      now
    )
    .run()

  return {
    id: input.id,
    title: input.title,
    format: input.format,
    concentrationTag: input.concentrationTag,
    notes: input.notes,
    priceInr: input.priceInr,
    mrpInr: input.mrpInr,
    categories: input.categories,
    inStock: input.inStock,
    imageKey: input.imageKey ?? null,
    createdAt: now,
    updatedAt: now,
  }
}

export async function updateProduct(
  db: D1Database,
  id: string,
  patch: UpdateProductInput
): Promise<ProductRecord | null> {
  const existing = await getProductById(db, id)
  if (!existing) return null

  const next: ProductRecord = {
    ...existing,
    title: patch.title ?? existing.title,
    format: patch.format ?? existing.format,
    concentrationTag: patch.concentrationTag ?? existing.concentrationTag,
    notes: patch.notes ?? existing.notes,
    priceInr: patch.priceInr ?? existing.priceInr,
    mrpInr: patch.mrpInr ?? existing.mrpInr,
    categories: patch.categories ?? existing.categories,
    inStock: patch.inStock ?? existing.inStock,
    imageKey: patch.imageKey !== undefined ? patch.imageKey : existing.imageKey,
    updatedAt: new Date().toISOString(),
  }

  await db
    .prepare(
      `UPDATE products
       SET title = ?, format = ?, concentration_tag = ?, notes = ?, price_inr = ?, mrp_inr = ?, categories = ?, in_stock = ?, image_key = ?, updated_at = ?
       WHERE id = ?`
    )
    .bind(
      next.title,
      next.format,
      next.concentrationTag,
      next.notes,
      next.priceInr,
      next.mrpInr,
      JSON.stringify(next.categories),
      next.inStock ? 1 : 0,
      next.imageKey,
      next.updatedAt,
      id
    )
    .run()

  return next
}

export async function deleteProduct(
  db: D1Database,
  id: string
): Promise<ProductRecord | null> {
  const existing = await getProductById(db, id)
  if (!existing) return null

  await db.prepare('DELETE FROM products WHERE id = ?').bind(id).run()
  return existing
}
