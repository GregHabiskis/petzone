// @vitest-environment node

import { afterEach, describe, expect, it, vi } from 'vitest'
import { emailLayout } from './email-html'
import { adminOrderEmail, orderConfirmationEmail } from './email-templates'

afterEach(() => vi.unstubAllEnvs())

describe('transactional email templates', () => {
  it('escapes customer-controlled values and renders a plain-text fallback', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://petzone.com.bd')
    const result = orderConfirmationEmail({
      orderNumber: 'PZ-1',
      firstName: '<script>alert(1)</script>',
      items: [{ productName: 'Food & treats', quantity: 1, unitPrice: 100 }],
      subtotal: 100,
      couponDiscount: 0,
      shippingCost: 50,
      bkashFee: 0,
      total: 150,
      paymentMethod: 'cash_on_delivery',
      paymentStatus: 'pending',
      status: 'received',
    })
    expect(result.html).not.toContain('<script>')
    expect(result.html).toContain('&lt;script&gt;')
    expect(result.text).toContain('PZ-1')
    expect(result.text).toContain('https://petzone.com.bd/orders')
  })

  it('keeps generic layout output valid for empty content', () => {
    const result = emailLayout('Test', '', 'Test')
    expect(result.html).toContain('<title>Test</title>')
    expect(result.text).toBe('Test')
  })

  it('links staff directly to the created Payload order', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://petzone.com.bd/')
    const result = adminOrderEmail({
      id: 42,
      orderNumber: 'PZ-42',
      items: [],
      subtotal: 0,
      couponDiscount: 0,
      shippingCost: 0,
      bkashFee: 0,
      total: 0,
      paymentMethod: 'cash_on_delivery',
      paymentStatus: 'pending',
      status: 'received',
    })
    expect(result.html).toContain('https://petzone.com.bd/admin/collections/orders/42')
    expect(result.html).not.toContain('petzone.com.bd//admin')
  })
})
