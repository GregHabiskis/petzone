import type { CollectionBeforeChangeHook } from 'payload'
import { acquireAdvisoryLocks } from './advisory-locks'

type OrderItem = {
  product?: number | string | { id: number | string } | null
  quantity: number
  unitPrice: number
  unitWeightGrams: number
  productName?: string
  sku?: string
  variantId?: string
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
  if (!req.context?.orderCommand) throw new Error('Order cancellation must use the controlled order workflow.')

  const orderItems = originalDoc?.items ?? data.items ?? []
  const productIds = [...new Set(orderItems.map((item: OrderItem) => {
    if (typeof item.product === 'object' && item.product !== null) return Number(item.product.id)
    return Number(item.product)
  }).filter((id: number) => Number.isFinite(id) && id > 0))].sort()

  await acquireAdvisoryLocks(req.payload, req, productIds.map((id) => `product:${id}`))

  const freshProducts = new Map<number, { stock?: number; variants?: Array<Record<string, unknown>> }>()
  for (const productId of productIds) {
    const fresh = await req.payload.findByID({ collection: 'products', id: productId, depth: 0, overrideAccess: true, req })
    freshProducts.set(productId, {
      stock: Number((fresh as { stock?: number }).stock ?? 0),
      variants: Array.isArray((fresh as { variants?: unknown }).variants)
        ? (fresh as { variants: Array<Record<string, unknown>> }).variants.map((variant) => ({ ...variant }))
        : undefined,
    })
  }

  for (const item of orderItems) {
    const productId = typeof item.product === 'object' && item.product !== null
      ? Number(item.product.id)
      : Number(item.product)
    if (!Number.isFinite(productId) || productId <= 0 || !item.quantity) continue

    const product = freshProducts.get(productId)
    if (!product) throw new Error(`Product ${productId} is unavailable for stock restoration.`)

    if (item.variantId) {
      const variant = product.variants?.find((candidate) => candidate.id === item.variantId)
      if (!variant) throw new Error(`Variant ${item.variantId} is unavailable for stock restoration.`)
      variant.stock = Number(variant.stock ?? 0) + item.quantity
    } else {
      product.stock = Number(product.stock ?? 0) + item.quantity
    }
  }

  for (const [productId, product] of freshProducts) {
    await req.payload.update({
      collection: 'products',
      id: productId,
      data: {
        stock: product.stock,
        ...(product.variants ? { variants: product.variants } : {}),
      },
      overrideAccess: true,
      req,
    })
  }

  data.stockRestored = true
  data.stockRestoredAt = new Date().toISOString()
  return data
}
