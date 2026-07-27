import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { brands } from '@/lib/brands'
import { products } from '@/lib/data'

let params = new URLSearchParams()
const replace = vi.fn()
const { trackEcommerceEvent } = vi.hoisted(() => ({ trackEcommerceEvent: vi.fn() }))

vi.mock('next/navigation', () => ({
  usePathname: () => '/shop',
  useRouter: () => ({ replace }),
  useSearchParams: () => params,
}))
vi.mock('@/components/product-card', () => ({ ProductCard: ({ product }: { product: { name: string } }) => <article>{product.name}</article> }))
vi.mock('@/lib/tracking', () => ({ safeSearchTerm: (value: string) => value.includes('@') ? undefined : value, trackEcommerceEvent }))

import { ShopCatalog } from '@/components/shop-catalog'

describe('ShopPage', () => {
  afterEach(() => {
    cleanup()
    params = new URLSearchParams()
    replace.mockClear()
    trackEcommerceEvent.mockClear()
  })

  it('initializes filtering from URL parameters', () => {
    params = new URLSearchParams('brand=Reflex%20Plus&pet=Cat&minPrice=1200&maxPrice=1300')
    render(<ShopCatalog products={products} brands={brands} />)
    expect(screen.getByText('Reflex Plus Adult Cat Food — Salmon')).toBeInTheDocument()
    expect(screen.queryByText('Royal Canin Regular Fit 32 Adult Cat Food')).not.toBeInTheDocument()
  })

  it('renders the exact required zero-result message', () => {
    params = new URLSearchParams('q=definitely-not-a-product')
    render(<ShopCatalog products={products} brands={brands} />)
    expect(screen.getByRole('heading', { name: 'No Products Found' })).toBeInTheDocument()
  })

  it('exposes keyboard-operable min and max price controls', () => {
    render(<ShopCatalog products={products} brands={brands} />)
    expect(screen.getByLabelText('Minimum price')).toHaveAttribute('type', 'range')
    expect(screen.getByLabelText('Maximum price')).toHaveAttribute('type', 'range')
  })

  it('tracks URL-driven searches but suppresses terms that may contain PII', () => {
    params = new URLSearchParams('q=cat')
    const { rerender } = render(<ShopCatalog products={products} brands={brands} />)
    expect(trackEcommerceEvent).toHaveBeenCalledWith({ name: 'search', search_term: 'cat', result_count: 3 })

    trackEcommerceEvent.mockClear()
    params = new URLSearchParams('q=greg@example.com')
    rerender(<ShopCatalog products={products} brands={brands} />)
    expect(trackEcommerceEvent).not.toHaveBeenCalled()
  })
})
