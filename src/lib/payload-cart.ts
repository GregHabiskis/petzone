import type { Payload, PayloadRequest } from 'payload'
import type { CouponCartItem } from './coupons'

type ProductRelation = string | number | { id: string | number; slug?: string | null; name?: string | null }

type PayloadCartProduct = {
  id: number
  slug: string
  sku: string
  name: string
  price: number
  weightGrams: number
  stock: number
  status?: 'draft' | 'active' | 'archived' | null
  categories?: ProductRelation[] | null
  variants?: Array<{ id?: string | null; name?: string | null; options?: unknown; sku?: string | null; price?: number | null; weightGrams?: number | null; stock?: number | null }> | null
}

export class PayloadCartUnavailableError extends Error {}

export type PayloadCartLine = {
  product: PayloadCartProduct
  quantity: number
  orderItem: {
    product: number
    productName: string
    sku: string
    variantId?: string
    variant?: string
    variantOptions?: Record<string, unknown>
    quantity: number
    unitPrice: number
    unitWeightGrams: number
  }
  couponItem: CouponCartItem
}

function relationKeys(relations: ProductRelation[] | null | undefined): string[] {
  return [...new Set((relations ?? []).flatMap((relation) => {
    if (typeof relation !== 'object') return [String(relation)]
    return [String(relation.id), relation.slug, relation.name].filter((value): value is string => Boolean(value))
  }))]
}

export async function resolvePayloadCart(
  payload: Pick<Payload, 'find'>,
  lines: Array<{ productId: string; variantId?: string; quantity: number }>,
  options: { checkStock?: boolean; req?: PayloadRequest } = {},
): Promise<PayloadCartLine[]> {
  const identifiers = [...new Set(lines.map((line) => line.productId.trim()).filter(Boolean))]
  const result = await payload.find({
    collection: 'products',
    where: {
      and: [
        { status: { equals: 'active' } },
        { or: [{ slug: { in: identifiers } }, { sku: { in: identifiers } }] },
      ],
    },
    depth: 1,
    limit: Math.max(identifiers.length, 1),
    pagination: false,
    overrideAccess: true,
    req: options.req,
  })
  const products = result.docs as unknown as PayloadCartProduct[]
  const byIdentifier = new Map<string, PayloadCartProduct>()
  // A SKU that collides with another product's slug would silently swap the
  // ordered product (and its price) — reject the identifier instead.
  const ambiguous = new Set<string>()
  for (const product of products) {
    for (const key of [product.slug, product.sku]) {
      const existing = byIdentifier.get(key)
      if (existing && existing.id !== product.id) ambiguous.add(key)
      else byIdentifier.set(key, product)
    }
  }

  return lines.map((line) => {
    const product = byIdentifier.get(line.productId)
    if (!product || ambiguous.has(line.productId) || product.status !== 'active') {
      throw new PayloadCartUnavailableError(`Unavailable product: ${line.productId}`)
    }
    const variants = product.variants ?? []
    const variant = line.variantId ? variants.find((item) => item.id === line.variantId) : undefined
    if (variants.length && (!variant || !variant.id || !variant.name || !variant.sku || variant.price == null || variant.weightGrams == null || variant.stock == null || (options.checkStock !== false && variant.stock < line.quantity))) throw new PayloadCartUnavailableError(`Unavailable product variant: ${line.productId}`)
    if (!variants.length && line.variantId) throw new PayloadCartUnavailableError(`Unexpected product variant: ${line.productId}`)
    if (!variant && options.checkStock !== false && product.stock < line.quantity) throw new PayloadCartUnavailableError(`Unavailable product: ${line.productId}`)
    const sku = variant?.sku ?? product.sku
    const price = variant?.price ?? product.price
    const weightGrams = variant?.weightGrams ?? product.weightGrams
    const variantOptions = variant?.options && typeof variant.options === 'object' && !Array.isArray(variant.options)
      ? Object.fromEntries(Object.entries(variant.options).filter((entry): entry is [string, unknown] => typeof entry[0] === 'string'))
      : undefined
    return {
      product,
      quantity: line.quantity,
      orderItem: {
        product: product.id,
        productName: product.name,
        sku,
        ...(variant?.id ? { variantId: variant.id, variant: variant.name || undefined, ...(variantOptions ? { variantOptions } : {}) } : {}),
        quantity: line.quantity,
        unitPrice: price,
        unitWeightGrams: weightGrams,
      },
      couponItem: {
        productKeys: [...new Set([String(product.id), product.slug, product.sku, sku])],
        categoryKeys: relationKeys(product.categories),
        lineTotal: price * line.quantity,
      },
    }
  })
}
