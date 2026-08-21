import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CartItem, Product } from '@/lib/commerce'

const product: Product = { id: 'client-cat-food', slug: 'cms-cat-food', name: 'Cat Food', brand: 'Pet Zone', category: 'Cat', price: 1_000, weightGrams: 1_000, image: '/media/reflex-salmon.jpg', inStock: true }
let cart: CartItem[] = [{ product, quantity: 1 }]
const clearCart = vi.fn()
const { trackEcommerceEvent } = vi.hoisted(() => ({ trackEcommerceEvent: vi.fn() }))

vi.mock('@/components/store-provider', () => ({ useStore: () => ({ cart, clearCart }) }))
vi.mock('@/lib/tracking', () => ({ analyticsItem: ({ product, quantity }: CartItem) => ({ item_id: product.id, quantity }), trackEcommerceEvent }))

import { CheckoutForm } from './checkout-form'

const baseCustomer = { firstName: 'Greg', lastName: 'Habiskis', phone: '01787101001', email: 'greg@example.com', streetAddress: 'Dhaka Road', city: 'Dhaka', postalCode: '1207' }

describe('CheckoutForm delivery unavailable areas', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    cart = [{ product, quantity: 1 }]
    clearCart.mockClear()
    trackEcommerceEvent.mockClear()
  })

  it('Test 8 — empty list does not block checkout', () => {
    render(<CheckoutForm customer={baseCustomer} deliveryUnavailableAreas={[]} />)
    expect(screen.getByRole('button', { name: /Place order/ })).not.toBeDisabled()
    expect(screen.queryByTestId('delivery-unavailable-error')).not.toBeInTheDocument()
  })

  it('Test 1 — exact city match blocks home delivery', () => {
    render(<CheckoutForm customer={{ ...baseCustomer, city: 'Khulna' }} deliveryUnavailableAreas={['Khulna']} />)
    expect(screen.getByRole('button', { name: /Place order/ })).toBeDisabled()
    expect(screen.getByTestId('delivery-unavailable-error')).toHaveTextContent(/We’re sorry/)
    expect(screen.getByTestId('delivery-unavailable-error')).toHaveTextContent('Khulna')
  })

  it('Test 2 — case insensitivity blocks', () => {
    render(<CheckoutForm customer={{ ...baseCustomer, city: 'khulna' }} deliveryUnavailableAreas={['Khulna']} />)
    expect(screen.getByRole('button', { name: /Place order/ })).toBeDisabled()
  })

  it('Test 3 — area inside full street address blocks', () => {
    render(<CheckoutForm customer={{ ...baseCustomer, streetAddress: 'House 10, Sonadanga, Khulna', city: 'Dhaka' }} deliveryUnavailableAreas={['Sonadanga']} />)
    expect(screen.getByRole('button', { name: /Place order/ })).toBeDisabled()
  })

  it('Test 4 — division multi-word blocks', () => {
    render(<CheckoutForm customer={{ ...baseCustomer, city: 'Dhaka Division' }} deliveryUnavailableAreas={['Dhaka Division']} />)
    expect(screen.getByRole('button', { name: /Place order/ })).toBeDisabled()
  })

  it('Test 5 — Bengali match blocks', () => {
    render(<CheckoutForm customer={{ ...baseCustomer, city: 'খুলনা' }} deliveryUnavailableAreas={['খুলনা']} />)
    expect(screen.getByRole('button', { name: /Place order/ })).toBeDisabled()
  })

  it('Test 6 — unrelated address not blocked', () => {
    render(<CheckoutForm customer={{ ...baseCustomer, city: 'Gopalganj' }} deliveryUnavailableAreas={['Khulna']} />)
    expect(screen.getByRole('button', { name: /Place order/ })).not.toBeDisabled()
    expect(screen.queryByTestId('delivery-unavailable-error')).not.toBeInTheDocument()
  })

  it('Test 7 — avoids false positive substring', () => {
    render(<CheckoutForm customer={{ ...baseCustomer, city: 'Khulnakhola' }} deliveryUnavailableAreas={['Khulna']} />)
    expect(screen.getByRole('button', { name: /Place order/ })).not.toBeDisabled()
    expect(screen.queryByTestId('delivery-unavailable-error')).not.toBeInTheDocument()
  })

  it('Test 9 — multiple areas: matching one still lists ALL areas', () => {
    render(<CheckoutForm customer={{ ...baseCustomer, city: 'Gopalganj' }} deliveryUnavailableAreas={['Khulna', 'Gopalganj', 'Sonadanga']} />)
    const error = screen.getByTestId('delivery-unavailable-error')
    expect(error).toHaveTextContent('Khulna, Gopalganj, Sonadanga')
  })

  it('Test 10 — address correction clears error and re-enables CTA', () => {
    render(<CheckoutForm customer={{ ...baseCustomer, city: 'Khulna' }} deliveryUnavailableAreas={['Khulna']} />)
    expect(screen.getByRole('button', { name: /Place order/ })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Dhaka' } })
    expect(screen.getByRole('button', { name: /Place order/ })).not.toBeDisabled()
    expect(screen.queryByTestId('delivery-unavailable-error')).not.toBeInTheDocument()
  })

  it('Test 10 — street address correction clears', () => {
    render(<CheckoutForm customer={{ ...baseCustomer, streetAddress: 'House 10, Sonadanga, Khulna', city: 'Dhaka' }} deliveryUnavailableAreas={['Sonadanga']} />)
    expect(screen.getByRole('button', { name: /Place order/ })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Street address'), { target: { value: 'House 10, Dhanmondi, Dhaka' } })
    expect(screen.getByRole('button', { name: /Place order/ })).not.toBeDisabled()
  })

  it('Test 12 — local pickup bypasses restriction', () => {
    render(<CheckoutForm customer={{ ...baseCustomer, city: 'Khulna' }} deliveryUnavailableAreas={['Khulna']} />)
    expect(screen.getByRole('button', { name: /Place order/ })).toBeDisabled()
    fireEvent.click(screen.getByRole('radio', { name: /Local pickup/i }))
    expect(screen.getByRole('button', { name: /Place order/ })).not.toBeDisabled()
    expect(screen.queryByTestId('delivery-unavailable-error')).not.toBeInTheDocument()
    // Switching back to home delivery re-blocks
    fireEvent.click(screen.getByRole('radio', { name: /Home delivery/i }))
    expect(screen.getByRole('button', { name: /Place order/ })).toBeDisabled()
  })

  it('shows error below CTA with role alert', () => {
    render(<CheckoutForm customer={{ ...baseCustomer, city: 'Khulna' }} deliveryUnavailableAreas={['Khulna']} />)
    const error = screen.getByTestId('delivery-unavailable-error')
    expect(error).toHaveAttribute('role', 'alert')
    // Ensure button is before error in DOM (below CTA)
    const button = screen.getByRole('button', { name: /Place order/ })
    expect(button.compareDocumentPosition(error) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('displays server delivery error below CTA when server rejects', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({
        error: 'We’re sorry, but home delivery is currently unavailable in the following areas: Khulna, Gopalganj. Please use a different delivery address or choose to pick up your order from our shop.',
        code: 'DELIVERY_UNAVAILABLE',
        issues: { shipping: ['We’re sorry, but home delivery is currently unavailable in the following areas: Khulna, Gopalganj. Please use a different delivery address or choose to pick up your order from our shop.'] },
      }),
    })
    vi.stubGlobal('fetch', fetchMock)
    // Start with eligible address so no live block prevents submit
    render(<CheckoutForm customer={{ ...baseCustomer, city: 'Dhaka' }} deliveryUnavailableAreas={['Khulna', 'Gopalganj']} />)
    // Change city to an unavailable one but use empty areas to avoid live block, then trigger server error via fetch
    // Actually live block would prevent fetch; so test server path by not providing live areas, but server will reject
    // Render without live areas, submit, server returns delivery error
    cleanup()
    render(<CheckoutForm customer={{ ...baseCustomer, city: 'Khulna' }} deliveryUnavailableAreas={[]} />)
    fireEvent.change(screen.getByLabelText('Your bKash number'), { target: { value: '01700000000' } })
    fireEvent.change(screen.getByLabelText('bKash Transaction ID'), { target: { value: 'TX123' } })
    fireEvent.click(screen.getByRole('button', { name: /Place order/ }))
    const error = await screen.findByTestId('delivery-unavailable-error')
    expect(error).toHaveTextContent('Khulna, Gopalganj')
  })
})
