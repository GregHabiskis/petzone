import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { products } from '@/lib/data'

const addToCart = vi.fn()
vi.mock('./store-provider', () => ({ useStore: () => ({ addToCart }) }))

import { ProductPurchaseAction } from './product-purchase-action'

describe('ProductPurchaseAction', () => {
  beforeEach(() => addToCart.mockClear())

  it('adds an in-stock product through the shared store action', () => {
    render(<ProductPurchaseAction product={products[0]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Add to cart' }))
    expect(addToCart).toHaveBeenCalledWith(products[0])
  })

  it('disables purchase for out-of-stock products', () => {
    const product = products.find((item) => !item.inStock)!
    render(<ProductPurchaseAction product={product} />)
    expect(screen.getByRole('button', { name: 'Out of stock' })).toBeDisabled()
  })

  it('selects a complete structured option combination before adding it', () => {
    const product = {
      ...products[0],
      id: 'variable-product',
      attributes: { Color: ['Black', 'White'], Size: ['Small', 'Large'] },
      variants: [{
        id: 'variant-black-small',
        name: 'Black / Small',
        sku: 'VAR-BS',
        price: 750,
        weightGrams: 700,
        stock: 4,
        inStock: true,
        options: { Color: 'Black', Size: 'Small' },
      }],
    }

    render(<ProductPurchaseAction product={product} />)
    expect(screen.getByRole('button', { name: 'Choose an option' })).toBeDisabled()

    fireEvent.click(screen.getByRole('combobox', { name: 'Color option' }))
    fireEvent.mouseDown(screen.getByRole('option', { name: 'Black' }))
    fireEvent.click(screen.getByRole('combobox', { name: 'Size option' }))
    fireEvent.mouseDown(screen.getByRole('option', { name: 'Small' }))

    const addButton = screen.getAllByRole('button', { name: 'Add to cart' }).at(-1)!
    expect(addButton).not.toBeDisabled()
    fireEvent.click(addButton)
    expect(addToCart).toHaveBeenCalledWith(product, product.variants[0])
  })
})
