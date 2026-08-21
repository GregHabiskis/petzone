import { commitTransaction, createLocalReq, initTransaction, killTransaction, type Payload, type PayloadRequest } from 'payload'
import { z } from 'zod'
import { shippingQuote, type PaymentMethod, type ShippingMethod } from '@/lib/commerce'
import { calculateDiscountedTotals, normalizeCouponCode, validateCouponWithPayload } from '@/lib/coupons'
import { acquireAdvisoryLocks } from '@/lib/advisory-locks'
import { getCustomerFromHeaders, type CustomerSessionUser } from '@/lib/customer-session'
import { logPayloadDiagnostic } from '@/lib/payload-diagnostics'
import { getPayloadClient } from '@/lib/payload-client'
import { PayloadCartUnavailableError, resolvePayloadCart } from '@/lib/payload-cart'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { getClientIp, isSameSiteRequest, readBoundedJson } from '@/lib/request-security'
import { createOrderNotificationIntents } from '@/lib/order-notifications'
import { queueNotificationDelivery } from '@/lib/notification-job'
import {
  DELIVERY_UNAVAILABLE_CODE,
  formatDeliveryUnavailableMessage,
  isDeliveryUnavailable,
  sanitizeUnavailableAreas,
} from '@/lib/delivery-areas'

const optionalNullableString = (max: number) => z.preprocess((value) => value === null ? undefined : value, z.string().trim().max(max).optional())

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
  bkashNumber: optionalNullableString(20),
  bkashTransactionId: optionalNullableString(64),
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

type CheckoutFieldErrors = Record<string, string[]>

function checkoutFieldErrors(issues: z.ZodIssue[]): CheckoutFieldErrors {
  const fieldErrors: CheckoutFieldErrors = {}
  for (const issue of issues) {
    const path = issue.path.map(String)
    const field = path[0] === 'contact' && path[1]
      ? path[1]
      : path[0] === 'shippingMethod'
        ? 'shipping'
        : path[0] === 'paymentMethod'
          ? 'payment'
          : path[0] === 'bkashNumber' || path[0] === 'bkashTransactionId' || path[0] === 'note'
            ? path[0]
            : 'form'
    const message = issue.message || 'Please check this value.'
    const messages = fieldErrors[field] ?? []
    if (!messages.includes(message)) messages.push(message)
    fieldErrors[field] = messages
  }
  return fieldErrors
}

/** Business-rule rejections (stock, coupon, payment replay) surface as 400s. */
class OrderRejected extends Error {}

class DeliveryUnavailableError extends OrderRejected {
  code = DELIVERY_UNAVAILABLE_CODE
}

async function readDeliveryUnavailableAreas(payload: Payload, req: PayloadRequest): Promise<string[]> {
  try {
    const doc = (await payload.findGlobal({
      slug: 'shipping',
      depth: 0,
      overrideAccess: false,
      req,
    } as never)) as unknown as { deliveryUnavailableAreas?: unknown }
    return sanitizeUnavailableAreas(doc?.deliveryUnavailableAreas)
  } catch {
    return []
  }
}

type OrderDoc = { id: number; orderNumber: string; total: number }

async function placeOrder(
  payload: Payload,
  user: CustomerSessionUser,
  parsed: z.infer<typeof schema>,
  couponCode: string | undefined,
  requestId: string,
): Promise<{ order: OrderDoc; created: boolean; notificationIds: number[] }> {
  const req = await createLocalReq({ user }, payload)
  let startedTransaction = false
  let stage = 'transaction-start'
  try {
    startedTransaction = await initTransaction(req)
    if (!startedTransaction) throw new Error('Order creation requires a database transaction.')

    // Identity locks are acquired before catalog reads so a retry can replay
    // without failing on the stock consumed by the original request.
    stage = 'identity-lock'
    const identityKeys = [
      `order-key:${user.id}:${parsed.idempotencyKey}`,
      ...(parsed.bkashTransactionId ? [`bkash-txn:${parsed.bkashTransactionId.toUpperCase()}`] : []),
    ]
    await acquireAdvisoryLocks(payload, req, identityKeys)

    stage = 'idempotency-read'
    const existing = await payload.find({
      collection: 'orders',
      where: { and: [{ customer: { equals: user.id } }, { idempotencyKey: { equals: parsed.idempotencyKey } }] },
      limit: 1,
      overrideAccess: true,
      req,
    })
    if (existing.totalDocs) {
      stage = 'idempotency-replay'
      await killTransaction(req as PayloadRequest & { payload: Payload })
      startedTransaction = false
      return { order: existing.docs[0] as unknown as OrderDoc, created: false, notificationIds: [] }
    }

    // Resolve identity without checking stock so product locks can be acquired
    // before the authoritative price, weight, and stock rebuild.
    stage = 'identity-cart'
    let identityCart
    try {
      identityCart = await resolvePayloadCart(payload, parsed.items, { checkStock: false, req })
    } catch (error) {
      if (!(error instanceof PayloadCartUnavailableError)) throw error
      throw new OrderRejected('Your cart contains an unavailable product.')
    }
    const lockKeys = [
      ...identityCart.map((line) => `product:${line.product.id}`),
      ...(couponCode ? [`coupon:${couponCode}`] : []),
    ]
    stage = 'resource-lock'
    await acquireAdvisoryLocks(payload, req, lockKeys)

    // Rebuild everything again after all relevant locks are held. Nothing from
    // the client cart or the pre-lock identity read is authoritative.
    stage = 'priced-cart'
    let pricedCart
    try {
      pricedCart = await resolvePayloadCart(payload, parsed.items, { req })
    } catch (error) {
      if (!(error instanceof PayloadCartUnavailableError)) throw error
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
    stage = 'stock-update'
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

    // Delivery area restrictions apply to home delivery only.
    stage = 'delivery-unavailable-check'
    if (parsed.shippingMethod === 'home_delivery') {
      const unavailableAreas = await readDeliveryUnavailableAreas(payload, req as PayloadRequest)
      if (
        unavailableAreas.length &&
        isDeliveryUnavailable(
          { streetAddress: parsed.contact.streetAddress, city: parsed.contact.city },
          unavailableAreas,
        )
      ) {
        throw new DeliveryUnavailableError(formatDeliveryUnavailableMessage(unavailableAreas))
      }
    }

    // bKash transaction IDs are single-use: replaying one across orders is fraud.
    stage = 'bkash-replay-check'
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

    stage = 'coupon-validation'
    const coupon = couponCode
      ? await validateCouponWithPayload(payload, couponCode, {
        subtotal,
        items: pricedCart.map((line) => line.couponItem),
      }, req)
      : { valid: true as const, discount: 0, discountedSubtotal: subtotal }
    if (!coupon.valid) throw new OrderRejected(coupon.error || 'This coupon cannot be applied.')
    const totals = calculateDiscountedTotals(subtotal, coupon.discount, shipping.rate, paymentMethod)

    stage = 'order-create'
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
    stage = 'commit'
    const notificationIds = await createOrderNotificationIntents(payload, order, ['order_confirmation', 'admin_new_order'], undefined, undefined, req)
    await commitTransaction(req as PayloadRequest & { payload: Payload })
    startedTransaction = false
    return { order: order as unknown as OrderDoc, created: true, notificationIds }
  } catch (error) {
    if (startedTransaction) await killTransaction(req as PayloadRequest & { payload: Payload }).catch(() => undefined)
    logPayloadDiagnostic({
      event: 'order-creation-failed',
      operation: 'store-order-create',
      caller: 'placeOrder',
      route: '/api/store/orders',
      requestId,
      stage,
    }, error instanceof OrderRejected ? new Error('Order rejected by business rule') : error)
    throw error
  }
}

export async function POST(request: Request) {
  const requestId = crypto.randomUUID()
  if (!isSameSiteRequest(request)) return Response.json({ error: 'Invalid request origin.' }, { status: 403 })

  let payload: Payload
  try {
    payload = await getPayloadClient('store-orders')
  } catch (error) {
    logPayloadDiagnostic({
      event: 'order-creation-failed',
      operation: 'store-order-create',
      caller: 'POST /api/store/orders',
      route: '/api/store/orders',
      requestId,
      stage: 'payload-initialization',
    }, error)
    return Response.json(
      { error: 'Could not place your order. Please try again.', requestId },
      { status: 500, headers: { 'x-request-id': requestId } },
    )
  }
  const user = await getCustomerFromHeaders(payload, request.headers)
  if (!user) return Response.json({ error: 'You must sign in before placing an order.' }, { status: 401 })

  const limit = checkRateLimit(`orders:${user.id}:${getClientIp(request.headers)}`, 30, 60 * 60_000)
  if (!limit.allowed) return rateLimitResponse(limit)

  const parsed = schema.safeParse(await readBoundedJson(request))
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((issue) => issue.path.length ? issue.path.join('.') : 'form'))]
    logPayloadDiagnostic({
      event: 'checkout-validation-failed',
      operation: 'store-order-validation',
      caller: 'POST /api/store/orders',
      route: '/api/store/orders',
      requestId,
      fields,
    }, new Error('Checkout validation failed'))
    return Response.json({ error: 'Please check your checkout details.', issues: checkoutFieldErrors(parsed.error.issues), requestId }, { status: 400, headers: { 'x-request-id': requestId } })
  }

  const couponCode = parsed.data.couponCode ? normalizeCouponCode(parsed.data.couponCode) : undefined
  try {
    const { order, created, notificationIds } = await placeOrder(payload, user, parsed.data, couponCode, requestId)
    for (const notificationId of notificationIds) await queueNotificationDelivery(payload, notificationId).catch(() => undefined)
    return Response.json({ orderNumber: order.orderNumber, total: order.total }, { status: created ? 201 : 200, headers: { 'x-request-id': requestId } })
  } catch (error) {
    if (error instanceof DeliveryUnavailableError) {
      return Response.json(
        {
          error: error.message,
          code: DELIVERY_UNAVAILABLE_CODE,
          issues: { shipping: [error.message] },
          requestId,
        },
        { status: 400, headers: { 'x-request-id': requestId } },
      )
    }
    if (error instanceof OrderRejected) return Response.json({ error: error.message, requestId }, { status: 400, headers: { 'x-request-id': requestId } })
    return Response.json({ error: 'Could not place your order. Please try again.', requestId }, { status: 500, headers: { 'x-request-id': requestId } })
  }
}
