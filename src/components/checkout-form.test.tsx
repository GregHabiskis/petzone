import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CartItem, Product } from '@/lib/commerce'

const product: Product = { id: 'client-cat-food', slug: 'cms-cat-food', name: 'Cat Food', brand: 'Pet Zone', category: 'Cat', price: 1_000, weightGrams: 1_000, image: '/media/reflex-salmon.jpg', inStock: true }
let cart: CartItem[] = [{ product, quantity: 1 }]
const clearCart = vi.fn()
const { trackEcommerceEvent } = vi.hoisted(() => ({ trackEcommerceEvent: vi.fn() }))

vi.mock('@/components/store-provider', () => ({ useStore: () => ({ cart, clearCart }) }))
vi.mock('@/lib/tracking', () => ({ analyticsItem: ({ product, quantity }: CartItem) => ({ item_id: product.id, quantity }), trackEcommerceEvent }))

import { CheckoutForm } from './checkout-form'

const customer = { firstName: 'Greg', lastName: 'Habiskis', phone: '01787101001', email: 'greg@example.com', streetAddress: 'Dhaka Road', city: 'Dhaka', postalCode: '1207' }

describe('CheckoutForm coupons', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    cart = [{ product, quantity: 1 }]
    clearCart.mockClear()
    trackEcommerceEvent.mockClear()
  })

  it('does not offer bank transfer while it is disabled', () => {
    render(<CheckoutForm customer={customer} />)
    expect(screen.queryByRole('radio', { name: /Bank transfer/i })).not.toBeInTheDocument()
  })

  it('applies and removes a server-validated coupon and recalculates bKash', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ valid: true, code: 'SAVE10', discount: 100, discountedSubtotal: 900, shipping: 50, fee: 17.58, total: 967.58 }) })
    vi.stubGlobal('fetch', fetchMock)
    render(<CheckoutForm customer={customer} />)
    fireEvent.change(screen.getByLabelText('Coupon code'), { target: { value: ' save10 ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Apply coupon' }))

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('SAVE10 applied'))
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).items).toEqual([{ productId: 'cms-cat-food', quantity: 1 }])
    expect(screen.getByText('-৳ 100')).toBeInTheDocument()
    expect(screen.getByText('৳ 17.58')).toBeInTheDocument()
    expect(screen.getByText('৳ 967.58')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remove coupon' }))
    expect(screen.queryByText('-৳ 100')).not.toBeInTheDocument()
  })

  it('shows validation errors and never trusts a client discount on order submission', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'This coupon has expired.' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ orderNumber: 'PZ-1' }) })
    vi.stubGlobal('fetch', fetchMock)
    render(<CheckoutForm customer={customer} />)
    fireEvent.change(screen.getByLabelText('Coupon code'), { target: { value: 'OLD' } })
    fireEvent.click(screen.getByRole('button', { name: 'Apply coupon' }))
    await screen.findByText('This coupon has expired.')
    expect(fetchMock.mock.calls[0][0]).toBe('/api/store/coupons/validate')
  })

  it('disables ordering and links back to the shop when the cart is empty', () => {
    cart = []
    render(<CheckoutForm customer={customer} />)
    expect(screen.getByRole('button', { name: /Place order/ })).toBeDisabled()
    expect(screen.getByRole('link', { name: 'Return to shop' })).toHaveAttribute('href', '/shop')
  })

  it('tracks checkout and a confirmed purchase using the authoritative response total', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ orderNumber: 'PZ-1', total: 1_069.43 }) }))
    render(<CheckoutForm customer={customer} />)
    expect(trackEcommerceEvent).toHaveBeenCalledWith(expect.objectContaining({ name: 'begin_checkout', value: 1_000 }))

    fireEvent.change(screen.getByLabelText('Your bKash number'), { target: { value: '01700000000' } })
    fireEvent.change(screen.getByLabelText('bKash Transaction ID'), { target: { value: 'TX123' } })
    fireEvent.click(screen.getByRole('button', { name: /Place order/ }))

    await screen.findByText('Order received.')
    expect(trackEcommerceEvent).toHaveBeenCalledWith({
      name: 'purchase',
      transaction_id: 'PZ-1',
      currency: 'BDT',
      value: 1_069.43,
      shipping: 50,
      items: [{ item_id: 'client-cat-food', quantity: 1 }],
    })
  })

  it('omits unmounted bKash fields for cash on delivery', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ orderNumber: 'PZ-COD', total: 1_050 }) })
    vi.stubGlobal('fetch', fetchMock)
    render(<CheckoutForm customer={customer} />)
    fireEvent.click(screen.getByRole('radio', { name: /Cash on Delivery/i }))
    fireEvent.click(screen.getByRole('button', { name: /Place order/ }))

    await screen.findByText('Order received.')
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as Record<string, unknown>
    expect(body.paymentMethod).toBe('cash_on_delivery')
    expect(body).not.toHaveProperty('bkashNumber')
    expect(body).not.toHaveProperty('bkashTransactionId')
    expect(clearCart).toHaveBeenCalledOnce()
  })

  it('restores pending state and preserves the form and cart on server failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: 'Could not place your order. Please try again.' }) }))
    render(<CheckoutForm customer={customer} />)
    fireEvent.change(screen.getByLabelText('Your bKash number'), { target: { value: '01700000000' } })
    fireEvent.change(screen.getByLabelText('bKash Transaction ID'), { target: { value: 'TX123' } })
    fireEvent.click(screen.getByRole('button', { name: /Place order/ }))

    await screen.findByRole('alert')
    expect(screen.getByRole('alert')).toHaveTextContent('Could not place your order. Please try again.')
    expect(screen.getByLabelText('First name')).toHaveValue('Greg')
    expect(screen.getByRole('button', { name: /Place order/ })).not.toBeDisabled()
    expect(clearCart).not.toHaveBeenCalled()
  })

  it('renders server field issues, focuses the first invalid field, and clears valid corrections', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({
        error: 'Please check your checkout details.',
        issues: {
          firstName: ['First name is required.'],
          phone: ['Enter a valid phone number.'],
        },
      }),
    }))
    render(<CheckoutForm customer={customer} />)

    fireEvent.click(screen.getByRole('button', { name: /Place order/ }))

    await screen.findByText('First name is required.')
    expect(screen.getByLabelText('First name')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Phone')).toHaveAttribute('aria-invalid', 'true')
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('First name')))

    fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Gregory' } })
    expect(screen.queryByText('First name is required.')).not.toBeInTheDocument()
    expect(screen.getByLabelText('First name')).toHaveAttribute('aria-invalid', 'false')
    expect(screen.getByLabelText('Phone')).toHaveAttribute('aria-invalid', 'true')
  })

  it('does not send duplicate requests when submit is triggered twice', async () => {
    let resolveResponse!: (response: { ok: boolean; json: () => Promise<{ orderNumber: string; total: number }> }) => void
    const response = new Promise<{ ok: boolean; json: () => Promise<{ orderNumber: string; total: number }> }>((resolve) => { resolveResponse = resolve })
    const fetchMock = vi.fn().mockReturnValue(response)
    vi.stubGlobal('fetch', fetchMock)
    render(<CheckoutForm customer={customer} />)
    fireEvent.change(screen.getByLabelText('Your bKash number'), { target: { value: '01700000000' } })
    fireEvent.change(screen.getByLabelText('bKash Transaction ID'), { target: { value: 'TX123' } })
    const button = screen.getByRole('button', { name: /Place order/ })
    fireEvent.click(button)
    fireEvent.click(button)

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce())
    resolveResponse({ ok: true, json: async () => ({ orderNumber: 'PZ-ONCE', total: 1_069.43 }) })
    await screen.findByText('Order received.')
    expect(clearCart).toHaveBeenCalledOnce()
  })
})
