import { commitTransaction, createLocalReq, initTransaction, killTransaction, type Payload, type PayloadRequest } from 'payload'
import { z } from 'zod'
import { shippingQuote, type PaymentMethod, type ShippingMethod } from '@/lib/commerce'
import { calculateDiscountedTotals, normalizeCouponCode, validateCouponWithPayload } from '@/lib/coupons'
import { acquireAdvisoryLocks } from '@/lib/advisory-locks'
import { getCustomerFromHeaders, type CustomerSessionUser } from '@/lib/customer-session'
import { getPayloadClient } from '@/lib/payload-client'
import { resolvePayloadCart } from '@/lib/payload-cart'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { getClientIp, isSameSiteRequest, readBoundedJson } from '@/lib/request-security'

const schema = z.object({
  items: z.array(z.object({ productId: z.string().trim().min(1).max(100), variantId: z.string().trim().min(1).max(100).optional(), quantity: z.number().int().min(1).max(99) })).min(1).max(50),
  contact: z.object({
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().min(1).max(80),
    phone: z.string().trim().regex(/^(?:\+?88)?01[3-9]\d{8}$/),
    email: z.union([z.literal(''), z.email()]).optional(),
    streetAddress: z.string().trim().min(4).max(500),
    city: z.string().trim().min(2).max(100),
    postalCode: z.string().trim().min(3).max(12),
  }),
  shippingMethod: z.enum(['home_delivery', 'local_pickup']).default('home_delivery'),
  paymentMethod: z.enum(['bkash', 'cash_on_delivery']).default('bkash'),
  bkashNumber: z.string().trim().max(20).optional(),
  bkashTransactionId: z.string().trim().max(64).optional(),
  idempotencyKey: z.string().uuid(),
  termsAccepted: z.literal(true),
  privacyAccepted: z.literal(true),
  note: z.string().trim().max(1000).optional(),
  couponCode: z.string().trim().max(64).optional(),
}).superRefine((data, ctx) => {
  if (data.paymentMethod === 'bkash') {
    if (!data.bkashNumber || !/^(?:\+?88)?01[3-9]\d{8}$/.test(data.bkashNumber)) ctx.addIssue({ code: 'custom', path: ['bkashNumber'], message: 'A valid bKash number is required.' })
    if (!data.bkashTransactionId || data.bkashTransactionId.length < 4) ctx.addIssue({ code: 'custom', path: ['bkashTransactionId'], message: 'The bKash transaction ID is required.' })
  }
})

/** Business-rule rejections (stock, coupon, payment replay) surface as 400s. */
class OrderRejected extends Error {}

type OrderDoc = { id: number; orderNumber: string; total: number }

async function placeOrder(
  payload: Payload,
  user: CustomerSessionUser,
  parsed: z.infer<typeof schema>,
  couponCode: string | undefined,
): Promise<{ order: OrderDoc; created: boolean }> {
  const req = await createLocalReq({ user }, payload)
  const startedTransaction = await initTransaction(req)
  if (!startedTransaction) throw new Error('Order creation requires a database transaction.')

  try {
    // Identity locks are acquired before catalog reads so a retry can replay
    // without failing on the stock consumed by the original request.
    const identityKeys = [
      `order-key:${user.id}:${parsed.idempotencyKey}`,
      ...(parsed.bkashTransactionId ? [`bkash-txn:${parsed.bkashTransactionId.toUpperCase()}`] : []),
    ]
    await acquireAdvisoryLocks(payload, req, identityKeys)

    const existing = await payload.find({
      collection: 'orders',
      where: { and: [{ customer: { equals: user.id } }, { idempotencyKey: { equals: parsed.idempotencyKey } }] },
      limit: 1,
      overrideAccess: true,
      req,
    })
    if (existing.totalDocs) {
      await killTransaction(req as PayloadRequest & { payload: Payload })
      return { order: existing.docs[0] as unknown as OrderDoc, created: false }
    }

    // Resolve identity without checking stock so product locks can be acquired
    // before the authoritative price, weight, and stock rebuild.
    let identityCart
    try {
      identityCart = await resolvePayloadCart(payload, parsed.items, { checkStock: false, req })
    } catch {
      throw new OrderRejected('Your cart contains an unavailable product.')
    }
    const lockKeys = [
      ...identityCart.map((line) => `product:${line.product.id}`),
      ...(couponCode ? [`coupon:${couponCode}`] : []),
    ]
    await acquireAdvisoryLocks(payload, req, lockKeys)

    // Rebuild everything again after all relevant locks are held. Nothing from
    // the client cart or the pre-lock identity read is authoritative.
    let pricedCart
    try {
      pricedCart = await resolvePayloadCart(payload, parsed.items, { req })
    } catch {
      throw new OrderRejected('Your cart contains an unavailable product.')
    }
    const orderItems = pricedCart.map((line) => line.orderItem)
    const subtotal = orderItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
    const totalWeightGrams = orderItems.reduce((sum, item) => sum + item.unitWeightGrams * item.quantity, 0)
    const shipping = shippingQuote(totalWeightGrams, parsed.shippingMethod as ShippingMethod)
    const paymentMethod = parsed.paymentMethod as PaymentMethod
    const acceptedAt = new Date().toISOString()
    const orderNumber = `PZ-${Date.now().toString(36).toUpperCase()}-${crypto.randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()}`

    // Stock is re-read and decremented inside the same transaction while the
    // per-product advisory locks serialize competing orders.
    for (const line of pricedCart) {
      const fresh = await payload.findByID({ collection: 'products', id: line.product.id, depth: 0, overrideAccess: true, req })
      if (line.orderItem.variantId) {
        const variants = [...(fresh.variants ?? [])]
        const index = variants.findIndex((variant) => variant.id === line.orderItem.variantId)
        const variant = variants[index]
        if (!variant || (variant.stock ?? 0) < line.quantity) throw new OrderRejected(`Insufficient stock for ${line.orderItem.productName}.`)
        variants[index] = { ...variant, stock: (variant.stock ?? 0) - line.quantity }
        await payload.update({ collection: 'products', id: line.product.id, data: { variants }, overrideAccess: true, req })
      } else {
        const stock = Number(fresh.stock ?? 0)
        if (stock < line.quantity) throw new OrderRejected(`Insufficient stock for ${line.orderItem.productName}.`)
        await payload.update({ collection: 'products', id: line.product.id, data: { stock: stock - line.quantity }, overrideAccess: true, req })
      }
    }

    // bKash transaction IDs are single-use: replaying one across orders is fraud.
    if (paymentMethod === 'bkash' && parsed.bkashTransactionId) {
      const replay = await payload.find({
        collection: 'orders',
        where: { bkashTransactionId: { equals: (parsed.bkashTransactionId ?? '').toUpperCase().trim() } },
        limit: 1,
        overrideAccess: true,
        req,
      })
      if (replay.totalDocs) throw new OrderRejected('This bKash transaction ID has already been used.')
    }

    const coupon = couponCode
      ? await validateCouponWithPayload(payload, couponCode, {
        subtotal,
        items: pricedCart.map((line) => line.couponItem),
      }, req)
      : { valid: true as const, discount: 0, discountedSubtotal: subtotal }
    if (!coupon.valid) throw new OrderRejected(coupon.error || 'This coupon cannot be applied.')
    const totals = calculateDiscountedTotals(subtotal, coupon.discount, shipping.rate, paymentMethod)

    const order = await payload.create({
      collection: 'orders',
      data: {
        orderNumber,
        customer: user.id,
        idempotencyKey: parsed.idempotencyKey,
        contact: { ...parsed.contact, email: parsed.contact.email || undefined },
        items: orderItems,
        subtotal,
        coupon: typeof coupon.couponId === 'number' ? coupon.couponId : undefined,
        couponCode: coupon.code,
        couponDiscount: coupon.discount,
        totalWeightGrams,
        shippingMethod: parsed.shippingMethod,
        shippingClass: shipping.shippingClass as 'Light Weight' | 'Medium Weight' | 'Heavy Weight' | 'Very Heavy Weight' | 'Local Pickup',
        shippingCost: shipping.rate,
        paymentMethod,
        bkashNumber: paymentMethod === 'bkash' ? parsed.bkashNumber : undefined,
        bkashTransactionId: paymentMethod === 'bkash' ? (parsed.bkashTransactionId ?? '').toUpperCase().trim() : undefined,
        bkashFee: totals.fee,
        total: totals.total,
        termsAcceptedAt: acceptedAt,
        privacyAcceptedAt: acceptedAt,
        note: parsed.note,
        paymentStatus: paymentMethod === 'bkash' ? 'submitted' : 'pending',
        status: 'received',
      },
      overrideAccess: true,
      req,
    })
    await commitTransaction(req as PayloadRequest & { payload: Payload })
    return { order: order as unknown as OrderDoc, created: true }
  } catch (error) {
    await killTransaction(req as PayloadRequest & { payload: Payload }).catch(() => undefined)
    throw error
  }
}

export async function POST(request: Request) {
  if (!isSameSiteRequest(request)) return Response.json({ error: 'Invalid request origin.' }, { status: 403 })

  const payload = await getPayloadClient('store-orders')
  const user = await getCustomerFromHeaders(payload, request.headers)
  if (!user) return Response.json({ error: 'You must sign in before placing an order.' }, { status: 401 })

  const limit = checkRateLimit(`orders:${user.id}:${getClientIp(request.headers)}`, 30, 60 * 60_000)
  if (!limit.allowed) return rateLimitResponse(limit)

  const parsed = schema.safeParse(await readBoundedJson(request))
  if (!parsed.success) return Response.json({ error: 'Please check your checkout details.', issues: parsed.error.flatten().fieldErrors }, { status: 400 })

  const couponCode = parsed.data.couponCode ? normalizeCouponCode(parsed.data.couponCode) : undefined
  try {
    const { order, created } = await placeOrder(payload, user, parsed.data, couponCode)
    return Response.json({ orderNumber: order.orderNumber, total: order.total }, { status: created ? 201 : 200 })
  } catch (error) {
    if (error instanceof OrderRejected) return Response.json({ error: error.message }, { status: 400 })
    return Response.json({ error: 'Could not place your order. Please try again.' }, { status: 500 })
  }
}
