import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Product } from '@/lib/commerce'

vi.mock('./store-provider', () => ({ useStore: () => ({ addToCart: vi.fn() }) }))
vi.mock('next/image', () => ({ default: ({ alt }: React.ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean }) => <span role="img" aria-label={alt} /> }))
vi.mock('next/link', () => ({ default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} {...props}>{children}</a> }))

import { ProductCard } from './product-card'

const product: Product = { id: 'food', slug: 'food', name: 'Pet food', brand: 'Pet Zone', category: 'Cat', price: 500, weightGrams: 500, image: '/food.jpg', inStock: true }

describe('ProductCard', () => {
  it('places the commerce action in the reusable card action row', () => {
    render(<ProductCard product={product} />)
    expect(screen.getByRole('button', { name: /add to cart/i }).parentElement).toHaveClass('card-actions')
  })

  it('uses the product URL for both the image and title links', () => {
    const { container } = render(<ProductCard product={product} />)
    const imageLink = container.querySelector('.product-image-link')
    const titleLink = container.querySelector('h3 a')

    expect(imageLink).toHaveAttribute('href', '/product/food')
    expect(titleLink).toHaveAttribute('href', '/product/food')
    expect(container.querySelector('a a')).toBeNull()
  })

  it('shows a price range for variable products with differing variant prices', () => {
    const variable: Product = {
      ...product,
      variants: [
        { id: 'a', name: '1kg', sku: 'A', price: 2150, weightGrams: 1000, stock: 2, inStock: true },
        { id: 'b', name: '3kg', sku: 'B', price: 3500, weightGrams: 3000, stock: 2, inStock: true },
      ],
    }
    render(<ProductCard product={variable} />)
    expect(screen.getByText('৳ 2,150 – ৳ 3,500')).toBeInTheDocument()
  })

  it('shows a single price when every variant costs the same', () => {
    const variable: Product = {
      ...product,
      price: 2150,
      variants: [
        { id: 'a', name: '1kg', sku: 'A', price: 2150, weightGrams: 1000, stock: 2, inStock: true },
        { id: 'b', name: '3kg', sku: 'B', price: 2150, weightGrams: 3000, stock: 2, inStock: true },
      ],
    }
    render(<ProductCard product={variable} />)
    expect(screen.getByText('৳ 2,150')).toBeInTheDocument()
  })
})
