'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '@/components/store-provider'
import { cartLineKey, cartTotal, cartWeightGrams, formatBDT, shippingQuote, type PaymentMethod, type ShippingMethod } from '@/lib/commerce'
import { calculateDiscountedTotals } from '@/lib/coupons'
import { analyticsItem, trackEcommerceEvent } from '@/lib/tracking'
import { formatDeliveryUnavailableMessage, isDeliveryUnavailable } from '@/lib/delivery-areas'

type Customer = { firstName: string; lastName: string; phone: string; email?: string | null; streetAddress: string; city: string; postalCode: string }
type FieldErrors = Record<string, string[]>
type TextFieldChangeEvent = React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>

const CHECKOUT_FIELD_ORDER = [
  'firstName',
  'lastName',
  'streetAddress',
  'city',
  'postalCode',
  'phone',
  'email',
  'shipping',
  'payment',
  'bkashNumber',
  'bkashTransactionId',
  'note',
  'form',
]

const phonePattern = /^(?:\+?88)?01[3-9]\d{8}$/

function formString(form: FormData, name: string): string | undefined {
  const value = form.get(name)
  return typeof value === 'string' ? value : undefined
}

function responseError(body: unknown): string {
  if (body && typeof body === 'object' && typeof (body as { error?: unknown }).error === 'string') {
    const message = (body as { error: string }).error
    if (message.length <= 240) return message
  }
  return 'Could not place your order. Please try again.'
}

function normalizeFieldErrors(value: unknown): FieldErrors {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(Object.entries(value).flatMap(([name, messages]) => {
    const values = Array.isArray(messages)
      ? messages.filter((message): message is string => typeof message === 'string' && message.length > 0)
      : typeof messages === 'string' && messages.length > 0 ? [messages] : []
    return values.length ? [[name, [...new Set(values)]]] : []
  }))
}

function isValidFieldValue(name: string, value: string): boolean {
  const trimmed = value.trim()
  switch (name) {
    case 'firstName':
    case 'lastName':
      return trimmed.length >= 1 && trimmed.length <= 80
    case 'streetAddress':
      return trimmed.length >= 4 && trimmed.length <= 500
    case 'city':
      return trimmed.length >= 2 && trimmed.length <= 100
    case 'postalCode':
      return trimmed.length >= 3 && trimmed.length <= 12
    case 'phone':
    case 'bkashNumber':
      return phonePattern.test(trimmed)
    case 'email':
      return trimmed.length === 0 || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
    case 'bkashTransactionId':
      return trimmed.length >= 4 && trimmed.length <= 64
    case 'note':
      return trimmed.length <= 1000
    default:
      return true
  }
}

export function CheckoutForm({ customer, deliveryUnavailableAreas = [] }: { customer: Customer; deliveryUnavailableAreas?: string[] }) {
  const { cart, clearCart } = useStore()
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>('home_delivery')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bkash')
  const [result, setResult] = useState<{ orderNumber: string } | null>(null)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [pending, setPending] = useState(false)
  const [couponInput, setCouponInput] = useState('')
  const [couponPending, setCouponPending] = useState(false)
  const [couponError, setCouponError] = useState('')
  const [coupon, setCoupon] = useState<{ code: string; discount: number; cartSignature: string } | null>(null)
  const [streetAddressValue, setStreetAddressValue] = useState(customer.streetAddress)
  const [cityValue, setCityValue] = useState(customer.city)
  const subtotal = cartTotal(cart)
  const cartSignature = cart.map(({ product, variant, quantity }) => `${cartLineKey(product.id, variant?.id)}:${quantity}`).sort().join('|')
  const idempotencyKey = useMemo(() => crypto.randomUUID(), [cartSignature])
  const appliedCoupon = coupon?.cartSignature === cartSignature ? coupon : null
  const weight = cartWeightGrams(cart)
  const shipping = shippingQuote(weight, shippingMethod)
  const totals = calculateDiscountedTotals(subtotal, appliedCoupon?.discount ?? 0, shipping.rate, paymentMethod)
  const fee = totals.fee
  const total = totals.total
  const checkoutTracked = useRef(false)
  const submitting = useRef(false)
  const focusInvalid = useRef(false)

  const sanitizedAreas = useMemo(
    () => deliveryUnavailableAreas.map((area) => area.trim()).filter(Boolean),
    [deliveryUnavailableAreas],
  )

  const liveDeliveryBlocked = useMemo(() => {
    if (shippingMethod !== 'home_delivery') return false
    if (!sanitizedAreas.length) return false
    return isDeliveryUnavailable({ streetAddress: streetAddressValue, city: cityValue }, sanitizedAreas)
  }, [shippingMethod, sanitizedAreas, streetAddressValue, cityValue])

  const liveDeliveryMessage = useMemo(() => {
    if (!liveDeliveryBlocked) return ''
    return formatDeliveryUnavailableMessage(sanitizedAreas)
  }, [liveDeliveryBlocked, sanitizedAreas])

  useEffect(() => {
    if (!cart.length || checkoutTracked.current) return
    checkoutTracked.current = true
    trackEcommerceEvent({ name: 'begin_checkout', currency: 'BDT', value: subtotal, items: cart.map(analyticsItem) })
  }, [cart, subtotal])

  useEffect(() => {
    if (!focusInvalid.current) return
    focusInvalid.current = false
    const firstInvalid = CHECKOUT_FIELD_ORDER.find((name) => fieldErrors[name]?.length)
    if (!firstInvalid || typeof document === 'undefined') return
    const target = firstInvalid === 'shipping' || firstInvalid === 'payment'
      ? document.querySelector<HTMLInputElement>(`input[name="${firstInvalid}"]`)
      : document.getElementById(firstInvalid)
    if (!(target instanceof HTMLElement)) return
    target.focus()
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    target.scrollIntoView?.({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' })
  }, [fieldErrors])

  if (result) return <section className="section shell"><div className="status-message order-success"><h1>Order received.</h1><p>Your order number is <strong>{result.orderNumber}</strong>. Track it from your protected order history.</p><Link className="primary-button" href="/orders">View my orders</Link></div></section>

  function fieldError(name: string): string | undefined {
    return fieldErrors[name]?.[0]
  }

  function handleFieldChange(name: string, event: TextFieldChangeEvent) {
    const nextValue = event.currentTarget.value
    if (name === 'streetAddress') setStreetAddressValue(nextValue)
    if (name === 'city') setCityValue(nextValue)

    // If editing delivery address, clear server shipping error when new input no longer matches
    if ((name === 'streetAddress' || name === 'city') && fieldErrors.shipping) {
      const nextStreet = name === 'streetAddress' ? nextValue : streetAddressValue
      const nextCity = name === 'city' ? nextValue : cityValue
      const stillBlocked = isDeliveryUnavailable({ streetAddress: nextStreet, city: nextCity }, sanitizedAreas)
      if (shippingMethod !== 'home_delivery' || !stillBlocked) {
        setFieldErrors((current) => {
          const next = { ...current }
          delete next.shipping
          return next
        })
      }
    }

    if (!isValidFieldValue(name, nextValue)) return
    setFieldErrors((current) => {
      if (!current[name]) return current
      const next = { ...current }
      delete next[name]
      return next
    })
  }

  function chooseShipping(method: ShippingMethod) {
    setShippingMethod(method)
    setFieldErrors((current) => {
      if (!current.shipping) return current
      const next = { ...current }
      delete next.shipping
      return next
    })
  }

  function choosePayment(method: PaymentMethod) {
    setPaymentMethod(method)
    setFieldErrors((current) => {
      const next = { ...current }
      delete next.payment
      if (method === 'cash_on_delivery') {
        delete next.bkashNumber
        delete next.bkashTransactionId
      }
      return next
    })
  }

  async function applyCoupon() {
    if (!couponInput.trim() || !cart.length) return
    setCouponPending(true)
    setCouponError('')
    const response = await fetch('/api/store/coupons/validate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ code: couponInput, items: cart.map(({ product, variant, quantity }) => ({ productId: product.slug, ...(variant ? { variantId: variant.id } : {}), quantity })), shippingMethod, paymentMethod }),
    })
    const body = await response.json()
    setCouponPending(false)
    if (!response.ok) {
      setCoupon(null)
      setCouponError(body.error || 'Could not apply this coupon.')
      return
    }
    setCoupon({ code: body.code, discount: body.discount, cartSignature })
    setCouponInput(body.code)
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    // Client-side delivery block — prevent request and show message below CTA
    if (liveDeliveryBlocked) {
      const message = formatDeliveryUnavailableMessage(sanitizedAreas)
      setFieldErrors((current) => ({ ...current, shipping: [message] }))
      setError(message)
      focusInvalid.current = true
      return
    }
    submitting.current = true
    setPending(true)
    setError('')
    const form = new FormData(event.currentTarget)
    try {
      const response = await fetch('/api/store/orders', {
        method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({
          items: cart.map(({ product, variant, quantity }) => ({ productId: product.slug, ...(variant ? { variantId: variant.id } : {}), quantity })),
          contact: {
            firstName: formString(form, 'firstName'),
            lastName: formString(form, 'lastName'),
            phone: formString(form, 'phone'),
            email: formString(form, 'email') ?? '',
            streetAddress: formString(form, 'streetAddress'),
            city: formString(form, 'city'),
            postalCode: formString(form, 'postalCode'),
          },
          shippingMethod,
          paymentMethod,
          ...(paymentMethod === 'bkash' ? { bkashNumber: formString(form, 'bkashNumber'), bkashTransactionId: formString(form, 'bkashTransactionId') } : {}),
          termsAccepted: true,
          privacyAccepted: true,
          note: formString(form, 'note'),
          couponCode: appliedCoupon?.code,
          idempotencyKey,
        }),
      })
      let body: unknown = null
      try {
        body = await response.json()
      } catch {
        body = null
      }
      if (!response.ok) {
        const issues = normalizeFieldErrors(body && typeof body === 'object' ? (body as { issues?: unknown }).issues : undefined)
        setFieldErrors(issues)
        if (Object.keys(issues).some((name) => name !== 'form')) focusInvalid.current = true
        setError(responseError(body))
        return
      }
      if (!body || typeof body !== 'object' || typeof (body as { orderNumber?: unknown }).orderNumber !== 'string' || typeof (body as { total?: unknown }).total !== 'number' || !Number.isFinite((body as { total: number }).total)) {
        setError('Could not place your order. Please try again.')
        return
      }
      const orderNumber = (body as { orderNumber: string }).orderNumber
      const authoritativeTotal = (body as { total: number }).total
      trackEcommerceEvent({ name: 'purchase', transaction_id: orderNumber, currency: 'BDT', value: authoritativeTotal, shipping: shipping.rate, items: cart.map(analyticsItem) })
      clearCart()
      setResult({ orderNumber })
    } catch {
      setError('Could not place your order. Please try again.')
    } finally {
      submitting.current = false
      setPending(false)
    }
  }

  const shippingError = fieldError('shipping')
  const paymentError = fieldError('payment')
  const serverDeliveryError = shippingError && shippingMethod === 'home_delivery' ? shippingError : ''
  const deliveryUnavailableError = liveDeliveryMessage || serverDeliveryError || ''
  const isDeliveryBlocked = Boolean(deliveryUnavailableError)

  return <section className="section shell"><form className="checkout-grid" noValidate onSubmit={submit} data-od-id="authenticated-checkout-form"><div className="form-card">
    <h2>Delivery details</h2>
    <div className="two-col">
      <div className="field"><label htmlFor="firstName">First name</label><input id="firstName" name="firstName" defaultValue={customer.firstName} required aria-invalid={Boolean(fieldError('firstName'))} aria-describedby={fieldError('firstName') ? 'firstName-error' : undefined} onChange={(event) => handleFieldChange('firstName', event)} />{fieldError('firstName') && <span id="firstName-error" className="field-error">{fieldError('firstName')}</span>}</div>
      <div className="field"><label htmlFor="lastName">Last name</label><input id="lastName" name="lastName" defaultValue={customer.lastName} required aria-invalid={Boolean(fieldError('lastName'))} aria-describedby={fieldError('lastName') ? 'lastName-error' : undefined} onChange={(event) => handleFieldChange('lastName', event)} />{fieldError('lastName') && <span id="lastName-error" className="field-error">{fieldError('lastName')}</span>}</div>
    </div>
    <div className="field"><label htmlFor="streetAddress">Street address</label><textarea id="streetAddress" name="streetAddress" value={streetAddressValue} required aria-invalid={Boolean(fieldError('streetAddress'))} aria-describedby={fieldError('streetAddress') ? 'streetAddress-error' : undefined} onChange={(event) => handleFieldChange('streetAddress', event)} />{fieldError('streetAddress') && <span id="streetAddress-error" className="field-error">{fieldError('streetAddress')}</span>}</div>
    <div className="two-col">
      <div className="field"><label htmlFor="city">City</label><input id="city" name="city" value={cityValue} required aria-invalid={Boolean(fieldError('city'))} aria-describedby={fieldError('city') ? 'city-error' : undefined} onChange={(event) => handleFieldChange('city', event)} />{fieldError('city') && <span id="city-error" className="field-error">{fieldError('city')}</span>}</div>
      <div className="field"><label htmlFor="postalCode">Postal code</label><input id="postalCode" name="postalCode" defaultValue={customer.postalCode} required aria-invalid={Boolean(fieldError('postalCode'))} aria-describedby={fieldError('postalCode') ? 'postalCode-error' : undefined} onChange={(event) => handleFieldChange('postalCode', event)} />{fieldError('postalCode') && <span id="postalCode-error" className="field-error">{fieldError('postalCode')}</span>}</div>
    </div>
    <div className="two-col">
      <div className="field"><label htmlFor="phone">Phone</label><input id="phone" name="phone" type="tel" defaultValue={customer.phone} required aria-invalid={Boolean(fieldError('phone'))} aria-describedby={fieldError('phone') ? 'phone-error' : undefined} onChange={(event) => handleFieldChange('phone', event)} />{fieldError('phone') && <span id="phone-error" className="field-error">{fieldError('phone')}</span>}</div>
      <div className="field"><label htmlFor="email">Email <span>(optional)</span></label><input id="email" name="email" type="email" defaultValue={customer.email || ''} aria-invalid={Boolean(fieldError('email'))} aria-describedby={fieldError('email') ? 'email-error' : undefined} onChange={(event) => handleFieldChange('email', event)} />{fieldError('email') && <span id="email-error" className="field-error">{fieldError('email')}</span>}</div>
    </div>

    <h2>Shipping</h2>
    <div className={`checkout-choice-group${shippingError && shippingMethod === 'home_delivery' && !liveDeliveryMessage ? ' has-error' : ''}`} role="radiogroup" aria-label="Shipping method" aria-invalid={Boolean(shippingError && !liveDeliveryMessage)} aria-describedby={shippingError && !liveDeliveryMessage ? 'shipping-error' : undefined}>
      <label className="payment-option"><input type="radio" name="shipping" value="home_delivery" checked={shippingMethod === 'home_delivery'} onChange={() => chooseShipping('home_delivery')} /> Home delivery, calculated by total cart weight</label>
      <label className="payment-option"><input type="radio" name="shipping" value="local_pickup" checked={shippingMethod === 'local_pickup'} onChange={() => chooseShipping('local_pickup')} /> Local pickup, free</label>
    </div>
    {shippingError && !liveDeliveryMessage && <span id="shipping-error" className="field-error">{shippingError}</span>}

    <h2>Payment</h2>
    <div className={`checkout-choice-group${paymentError ? ' has-error' : ''}`} role="radiogroup" aria-label="Payment method" aria-invalid={Boolean(paymentError)} aria-describedby={paymentError ? 'payment-error' : undefined}>
      <label className="payment-option"><input type="radio" name="payment" value="bkash" checked={paymentMethod === 'bkash'} onChange={() => choosePayment('bkash')} /> bKash SEND MONEY: 1.85% fee</label>
      <label className="payment-option"><input type="radio" name="payment" value="cash_on_delivery" checked={paymentMethod === 'cash_on_delivery'} onChange={() => choosePayment('cash_on_delivery')} /> Cash on Delivery</label>
    </div>
    {paymentError && <span id="payment-error" className="field-error">{paymentError}</span>}
    {paymentMethod === 'bkash' && <div className="payment-details"><p>Send Money to <strong>+8801787-101001</strong>, including the 1.85% fee shown in your order summary.</p><div className="two-col">
      <div className="field"><label htmlFor="bkashNumber">Your bKash number</label><input id="bkashNumber" name="bkashNumber" type="tel" required aria-invalid={Boolean(fieldError('bkashNumber'))} aria-describedby={fieldError('bkashNumber') ? 'bkashNumber-error' : undefined} onChange={(event) => handleFieldChange('bkashNumber', event)} />{fieldError('bkashNumber') && <span id="bkashNumber-error" className="field-error">{fieldError('bkashNumber')}</span>}</div>
      <div className="field"><label htmlFor="bkashTransactionId">bKash Transaction ID</label><input id="bkashTransactionId" name="bkashTransactionId" required aria-invalid={Boolean(fieldError('bkashTransactionId'))} aria-describedby={fieldError('bkashTransactionId') ? 'bkashTransactionId-error' : undefined} onChange={(event) => handleFieldChange('bkashTransactionId', event)} />{fieldError('bkashTransactionId') && <span id="bkashTransactionId-error" className="field-error">{fieldError('bkashTransactionId')}</span>}</div>
    </div></div>}
    <div className="field"><label htmlFor="note">Order note (optional)</label><textarea id="note" name="note" aria-invalid={Boolean(fieldError('note'))} aria-describedby={fieldError('note') ? 'note-error' : undefined} onChange={(event) => handleFieldChange('note', event)} />{fieldError('note') && <span id="note-error" className="field-error">{fieldError('note')}</span>}</div>
    <p className="consent-text">By placing an order on our website, you are agreeing with our <Link href="/terms-and-conditions" target="_blank">Terms & Conditions</Link> and <Link href="/privacy-policy" target="_blank">Privacy Policy</Link>.</p>
    {error && !isDeliveryBlocked && <p className="form-error" role="alert">{error}</p>}
  </div>
  <aside className="summary-card"><h2>Your order</h2>{cart.map((item) => <div className="summary-line" key={item.product.id}><span>{item.product.name} × {item.quantity}</span><b>{formatBDT(item.product.price * item.quantity)}</b></div>)}<div className="coupon-control"><label htmlFor="couponCode">Coupon code</label><div><input id="couponCode" value={couponInput} onChange={(event) => setCouponInput(event.target.value)} disabled={Boolean(appliedCoupon) || !cart.length} /><button type="button" onClick={applyCoupon} disabled={couponPending || Boolean(appliedCoupon) || !couponInput.trim() || !cart.length}>{couponPending ? 'Applying…' : 'Apply coupon'}</button></div>{appliedCoupon && <p className="coupon-success" role="status"><strong>{appliedCoupon.code} applied</strong><button type="button" aria-label="Remove coupon" onClick={() => { setCoupon(null); setCouponInput(''); setCouponError('') }}>Remove</button></p>}{couponError && <p className="form-error" role="alert">{couponError}</p>}</div><div className="summary-line"><span>Weight</span><span>{(weight / 1000).toFixed(2)} kg</span></div>{appliedCoupon && <><div className="summary-line"><span>Subtotal</span><span>{formatBDT(subtotal)}</span></div><div className="summary-line coupon-discount"><span>Coupon discount</span><span>-{formatBDT(appliedCoupon.discount)}</span></div></>}<div className="summary-line"><span>{shipping.shippingClass}</span><span>{formatBDT(shipping.rate)}</span></div>{fee > 0 && <div className="summary-line"><span>bKash fee (1.85%)</span><span>{formatBDT(fee)}</span></div>}<div className="summary-line total"><span>Total</span><span>{formatBDT(total)}</span></div><button className="primary-button" disabled={!cart.length || pending || isDeliveryBlocked}>{pending ? 'Placing order…' : `Place order · ${formatBDT(total)}`}</button>{isDeliveryBlocked && <p className="form-error" role="alert" data-testid="delivery-unavailable-error">{deliveryUnavailableError}</p>}{!cart.length && <p className="empty-cart-help">Your cart is empty. <Link href="/shop">Return to shop</Link>.</p>}<p><small>Authenticated checkout · Delivery across Bangladesh</small></p></aside></form></section>
}
