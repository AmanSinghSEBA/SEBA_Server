import type { CatalogProduct } from '../../src/data/catalog.js'

interface StoredRow {
  id: string
  title: string
  format: string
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

export interface MockD1Options {
  simulatedSizeBytes?: number
}

/**
 * Lightweight in-memory D1Database test double supporting the parameterized
 * prepared statements used by `src/db/products.ts` and storage quota probes.
 */
export function createMockD1(
  initialProducts: readonly CatalogProduct[],
  options: MockD1Options = {}
): D1Database {
  const rows = new Map<string, StoredRow>()
  for (const p of initialProducts) {
    rows.set(p.id, {
      id: p.id,
      title: p.title,
      format: p.format,
      concentration_tag: p.concentrationTag,
      notes: p.notes,
      price_inr: p.priceInr,
      mrp_inr: p.mrpInr,
      categories: JSON.stringify(p.categories),
      in_stock: p.inStock ? 1 : 0,
      image_key: null,
      created_at: '2026-12-10T00:00:00.000Z',
      updated_at: '2026-12-10T00:00:00.000Z',
    })
  }

  function computeMockSizeBytes(): number {
    if (typeof options.simulatedSizeBytes === 'number') {
      return options.simulatedSizeBytes
    }
    let total = 16_384
    for (const row of rows.values()) {
      total += JSON.stringify(row).length
    }
    return total
  }

  function makeStatement(query: string, bound: unknown[] = []): D1PreparedStatement {
    const normalized = query.replace(/\s+/g, ' ').trim()

    return {
      bind(...values: unknown[]) {
        return makeStatement(normalized, values)
      },
      async first<T = Record<string, unknown>>() {
        if (normalized.includes('WHERE id = ?')) {
          const id = String(bound[0])
          return (rows.get(id) ?? null) as T | null
        }
        return null
      },
      async all<T = Record<string, unknown>>() {
        let list = Array.from(rows.values())

        if (normalized.includes('WHERE id IN (')) {
          const idSet = new Set(bound.map(String))
          list = list.filter((row) => idSet.has(row.id))
        } else {
          let idx = 0
          if (normalized.includes('format = ?')) {
            const fmt = String(bound[idx++])
            list = list.filter((row) => row.format === fmt)
          }
          if (normalized.includes('in_stock = ?')) {
            const stock = Number(bound[idx++])
            list = list.filter((row) => row.in_stock === stock)
          }
          if (normalized.includes('LOWER(title) LIKE ?')) {
            const pattern = String(bound[idx++]).replace(/%/g, '').toLowerCase()
            idx++ // second placeholder for notes
            list = list.filter(
              (row) =>
                row.title.toLowerCase().includes(pattern) ||
                row.notes.toLowerCase().includes(pattern)
            )
          }
        }

        list.sort((a, b) =>
          a.created_at !== b.created_at
            ? a.created_at.localeCompare(b.created_at)
            : a.id.localeCompare(b.id)
        )

        return {
          results: list as unknown as T[],
          success: true,
          meta: {
            duration: 0,
            size_after: 0,
            rows_read: list.length,
            rows_written: 0,
            last_row_id: 0,
            changed_db: false,
            changes: 0,
          },
        }
      },
      async run() {
        if (normalized.startsWith('INSERT INTO products')) {
          const row: StoredRow = {
            id: String(bound[0]),
            title: String(bound[1]),
            format: String(bound[2]),
            concentration_tag: String(bound[3]),
            notes: String(bound[4]),
            price_inr: Number(bound[5]),
            mrp_inr: Number(bound[6]),
            categories: String(bound[7]),
            in_stock: Number(bound[8]),
            image_key: bound[9] ? String(bound[9]) : null,
            created_at: String(bound[10]),
            updated_at: String(bound[11]),
          }
          rows.set(row.id, row)
        } else if (normalized.startsWith('UPDATE products')) {
          const id = String(bound[10])
          const existing = rows.get(id)
          if (existing) {
            rows.set(id, {
              ...existing,
              title: String(bound[0]),
              format: String(bound[1]),
              concentration_tag: String(bound[2]),
              notes: String(bound[3]),
              price_inr: Number(bound[4]),
              mrp_inr: Number(bound[5]),
              categories: String(bound[6]),
              in_stock: Number(bound[7]),
              image_key: bound[8] ? String(bound[8]) : null,
              updated_at: String(bound[9]),
            })
          }
        } else if (normalized.startsWith('DELETE FROM products')) {
          rows.delete(String(bound[0]))
        }

        return {
          results: [],
          success: true,
          meta: {
            duration: 0,
            size_after: computeMockSizeBytes(),
            rows_read: 0,
            rows_written: normalized.startsWith('SELECT') ? 0 : 1,
            last_row_id: 0,
            changed_db: !normalized.startsWith('SELECT'),
            changes: normalized.startsWith('SELECT') ? 0 : 1,
          },
        }
      },
      async raw() {
        return []
      },
    } as unknown as D1PreparedStatement
  }

  return {
    prepare(query: string) {
      return makeStatement(query)
    },
    async batch() {
      return []
    },
    async exec() {
      return { count: 0, duration: 0 }
    },
    async dump() {
      return new ArrayBuffer(0)
    },
    withSession() {
      return {} as D1DatabaseSession
    },
  } as unknown as D1Database
}

/**
 * Lightweight in-memory R2Bucket test double for media upload/get/delete tests.
 */
export function createMockR2(): R2Bucket & { keys: () => string[] } {
  const objects = new Map<
    string,
    { bytes: Uint8Array; contentType: string; etag: string }
  >()

  return {
    keys: () => Array.from(objects.keys()),
    async put(key: string, value: ReadableStream | ArrayBuffer | ArrayBufferView | string | Blob, options?: R2PutOptions) {
      let bytes: Uint8Array
      if (value instanceof ReadableStream) {
        const buffer = await new Response(value).arrayBuffer()
        bytes = new Uint8Array(buffer)
      } else if (value instanceof ArrayBuffer) {
        bytes = new Uint8Array(value)
      } else if (typeof value === 'string') {
        bytes = new TextEncoder().encode(value)
      } else if (value instanceof Blob) {
        bytes = new Uint8Array(await value.arrayBuffer())
      } else {
        bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
      }

      const contentType =
        options?.httpMetadata &&
        typeof options.httpMetadata === 'object' &&
        'contentType' in options.httpMetadata &&
        options.httpMetadata.contentType
          ? options.httpMetadata.contentType
          : 'application/octet-stream'

      const etag = `"mock-${bytes.byteLength}"`
      objects.set(key, { bytes, contentType, etag })

      return {
        key,
        size: bytes.byteLength,
        etag,
        httpEtag: etag,
      } as unknown as R2Object
    },
    async get(key: string) {
      const entry = objects.get(key)
      if (!entry) return null
      return {
        key,
        size: entry.bytes.byteLength,
        etag: entry.etag,
        httpEtag: entry.etag,
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(entry.bytes)
            controller.close()
          },
        }),
        writeHttpMetadata(headers: Headers) {
          headers.set('content-type', entry.contentType)
        },
      } as unknown as R2ObjectBody
    },
    async delete(keys: string | string[]) {
      const list = Array.isArray(keys) ? keys : [keys]
      for (const key of list) {
        objects.delete(key)
      }
    },
    async list(options?: R2ListOptions) {
      const allEntries = Array.from(objects.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .filter(([key]) =>
          options?.prefix ? key.startsWith(options.prefix) : true
        )

      const startIndex = options?.cursor ? Number(options.cursor) : 0
      const limit = options?.limit ?? 1000
      const slice = allEntries.slice(startIndex, startIndex + limit)
      const nextIndex = startIndex + slice.length
      const truncated = nextIndex < allEntries.length

      return {
        objects: slice.map(([key, entry]) => ({
          key,
          size: entry.bytes.byteLength,
          etag: entry.etag,
          httpEtag: entry.etag,
        })),
        truncated,
        cursor: truncated ? String(nextIndex) : undefined,
        delimitedPrefixes: [],
      } as unknown as R2Objects
    },
  } as unknown as R2Bucket & { keys: () => string[] }
}
