import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Product } from '@/lib/commerce'

const { trackEcommerceEvent } = vi.hoisted(() => ({ trackEcommerceEvent: vi.fn() }))
vi.mock('@/lib/tracking', () => ({
  analyticsItem: ({ product, quantity }: { product: Product; quantity: number }) => ({ item_id: product.id, quantity }),
  trackEcommerceEvent,
}))

import { ProductViewTracker } from './product-view-tracker'

describe('ProductViewTracker', () => {
  it('tracks one product view per mount', () => {
    const product = { id: 'cat-food', price: 500 } as Product
    render(<ProductViewTracker product={product} />)
    expect(trackEcommerceEvent).toHaveBeenCalledOnce()
    expect(trackEcommerceEvent).toHaveBeenCalledWith({
      name: 'view_item',
      currency: 'BDT',
      value: 500,
      items: [{ item_id: 'cat-food', quantity: 1 }],
    })
  })
})
