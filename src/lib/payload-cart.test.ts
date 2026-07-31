import { describe, expect, it, vi } from 'vitest'
import type { Payload } from 'payload'
import { resolvePayloadCart } from './payload-cart'

const activeProduct = {
  id: 41,
  slug: 'cms-cat-food',
  sku: 'CAT-41',
  name: 'CMS Cat Food',
  price: 799,
  weightGrams: 1200,
  stock: 5,
  status: 'active',
  categories: [{ id: 7, slug: 'cat', name: 'Cat' }],
}

describe('resolvePayloadCart', () => {
  it('prices and identifies cart lines only from active Payload products', async () => {
    const find = vi.fn(async () => ({ docs: [activeProduct] }))
    const result = await resolvePayloadCart({ find } as unknown as Pick<Payload, 'find'>, [{ productId: 'cms-cat-food', quantity: 2 }])

    expect(find).toHaveBeenCalledWith(expect.objectContaining({ collection: 'products', depth: 1 }))
    expect(find).toHaveBeenCalledWith(expect.not.objectContaining({ locale: expect.anything() }))
    expect(result).toEqual([{
      product: activeProduct,
      quantity: 2,
      orderItem: { product: 41, productName: 'CMS Cat Food', sku: 'CAT-41', quantity: 2, unitPrice: 799, unitWeightGrams: 1200 },
      couponItem: { productKeys: ['41', 'cms-cat-food', 'CAT-41'], categoryKeys: ['7', 'cat', 'Cat'], lineTotal: 1598 },
    }])
  })

  it('rejects missing, inactive, and understocked products', async () => {
    const find = vi.fn(async () => ({ docs: [{ ...activeProduct, stock: 1 }] }))
    await expect(resolvePayloadCart({ find } as unknown as Pick<Payload, 'find'>, [{ productId: 'cms-cat-food', quantity: 2 }]))
      .rejects.toThrow('Unavailable product: cms-cat-food')
  })

  it('snapshots selected variant options from Payload', async () => {
    const find = vi.fn(async () => ({ docs: [{
      ...activeProduct,
      variants: [{ id: 'variant-small', name: 'Small', options: { Size: 'Small' }, sku: 'CAT-41-S', price: 850, weightGrams: 1300, stock: 4 }],
    }] }))
    const result = await resolvePayloadCart({ find } as unknown as Pick<Payload, 'find'>, [{ productId: 'cms-cat-food', variantId: 'variant-small', quantity: 2 }])

    expect(result[0].orderItem).toMatchObject({
      variantId: 'variant-small',
      variantOptions: { Size: 'Small' },
      sku: 'CAT-41-S',
      unitPrice: 850,
    })
  })
})
