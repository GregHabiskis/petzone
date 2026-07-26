import type { CollectionBeforeChangeHook } from 'payload'

type OrderItem = {
  product?: number | string | { id: number | string } | null
  quantity: number
  unitPrice: number
  unitWeightGrams: number
  productName?: string
  sku?: string
}

type OrderData = {
  id: number | string
  status?: string
  stockRestored?: boolean | null
  stockRestoredAt?: string | null
  items?: OrderItem[]
}

export const restoreStockOnCancel: CollectionBeforeChangeHook<OrderData> = async ({ data, originalDoc, req, operation }) => {
  if (operation !== 'update') return data
  if (data.status !== 'cancelled') return data
  if (originalDoc?.status === 'cancelled') return data
  if (data.stockRestored) return data

  const orderItems = data.items ?? originalDoc?.items ?? []

  type LockClient = { query: (q: string, v?: unknown[]) => Promise<unknown>; release: () => void }
  const pool = (req.payload.db as unknown as { pool: { connect: () => Promise<LockClient> } }).pool
  const client = await pool.connect()
  try {
    await client.query('begin')

    const rawIds = orderItems.map((item: OrderItem) => {
      if (typeof item.product === 'object' && item.product !== null) return Number(item.product.id)
      return Number(item.product)
    }).filter((id: number) => Number.isFinite(id))
    const productIds = [...new Set(rawIds)].sort()

    for (const id of productIds) {
      await client.query('select pg_advisory_xact_lock(hashtext($1))', [`petzone:product:${id}`])
    }

    for (const item of orderItems) {
      const productId = typeof item.product === 'object' && item.product !== null
        ? Number(item.product.id)
        : Number(item.product)
      if (!Number.isFinite(productId) || productId <= 0 || !item.quantity) continue

      const fresh = await req.payload.findByID({ collection: 'products', id: productId, depth: 0, overrideAccess: true, req })
      const currentStock = Number((fresh as { stock?: number }).stock ?? 0)
      await req.payload.update({ collection: 'products', id: productId, data: { stock: currentStock + item.quantity }, overrideAccess: true, req })
    }

    await client.query('commit')
    data.stockRestored = true
    data.stockRestoredAt = new Date().toISOString()
  } catch (error) {
    try { await client.query('rollback') } catch { /* rollback failure is safe to ignore */ }
    throw error
  } finally {
    client.release()
  }

  return data
}
