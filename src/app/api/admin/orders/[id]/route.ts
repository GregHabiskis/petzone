import { commitTransaction, createLocalReq, initTransaction, killTransaction, type Payload, type PayloadRequest } from 'payload'
import { z } from 'zod'
import { acquireAdvisoryLocks } from '@/lib/advisory-locks'
import { isProductCSVStaff, isSameOriginAdminRequest } from '@/lib/admin-product-csv'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { OrderWorkflowError, validateOrderTransition } from '@/lib/order-workflow'
import { getPayloadClient } from '@/lib/payload-client'
import { readBoundedJson } from '@/lib/request-security'
import { createOrderNotificationIntents } from '@/lib/order-notifications'
import { queueNotificationDelivery } from '@/lib/notification-job'

const schema = z.object({
  status: z.enum(['received', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled']).optional(),
  paymentStatus: z.enum(['pending', 'submitted', 'verified', 'failed', 'refunded']).optional(),
  reason: z.string().trim().min(2).max(1000).optional(),
  note: z.string().trim().max(1000).optional(),
}).refine((data) => Boolean(data.status || data.paymentStatus), {
  message: 'Choose an order status or payment status.',
})

function isNotFound(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'status' in error && error.status === 404)
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isSameOriginAdminRequest(request)) return Response.json({ error: 'Invalid request origin.' }, { status: 403 })

  const payload = await getPayloadClient('admin-order-workflow')
  const { user } = await payload.auth({ headers: request.headers })
  if (!user) return Response.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isProductCSVStaff(user)) return Response.json({ error: 'Staff access required.' }, { status: 403 })

  const limit = checkRateLimit(`admin-order:${user.id}`, 120, 60 * 60_000)
  if (!limit.allowed) return rateLimitResponse(limit)

  const orderId = Number((await params).id)
  if (!Number.isInteger(orderId) || orderId <= 0) return Response.json({ error: 'Invalid order ID.' }, { status: 400 })

  const parsed = schema.safeParse(await readBoundedJson(request).catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Please provide a valid order transition.', issues: parsed.error.flatten().fieldErrors }, { status: 400 })

  const req = await createLocalReq({ user, context: { orderCommand: true } }, payload)
  const startedTransaction = await initTransaction(req)
  if (!startedTransaction) return Response.json({ error: 'Order transitions require a database transaction.' }, { status: 500 })

  try {
    await acquireAdvisoryLocks(payload, req, [`order:${orderId}`])
    const order = await payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true, req }) as {
      id: number
      status: 'received' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled'
      paymentStatus: 'pending' | 'submitted' | 'verified' | 'failed' | 'refunded'
    }

    validateOrderTransition(order, parsed.data, parsed.data.reason)

    const data: Record<string, unknown> = {}
    if (parsed.data.status) {
      data.status = parsed.data.status
      if (parsed.data.status === 'cancelled') data.cancellationReason = parsed.data.reason
    }
    if (parsed.data.paymentStatus) {
      data.paymentStatus = parsed.data.paymentStatus
      if (parsed.data.paymentStatus === 'failed') data.paymentFailureReason = parsed.data.reason
      if (parsed.data.paymentStatus === 'refunded') data.refundReason = parsed.data.reason
    }

    const updated = await payload.update({
      collection: 'orders',
      id: orderId,
      data,
      overrideAccess: true,
      req,
    })
    const occurredAt = new Date().toISOString()
    const eventBase = {
      order: orderId,
      actor: user.id,
      source: 'staff' as const,
      reason: parsed.data.reason,
      note: parsed.data.note,
      visibleToCustomer: true,
      occurredAt,
    }

    const orderEventIds: { order_status?: number | string; payment_status?: number | string } = {}
    if (parsed.data.status) {
      const statusEvent = await payload.create({
        collection: 'order-events',
        data: { ...eventBase, eventType: 'status', status: parsed.data.status },
        overrideAccess: true,
        req,
      })
      orderEventIds.order_status = (statusEvent as { id: number | string }).id
    }
    if (parsed.data.paymentStatus) {
      const paymentEvent = await payload.create({
        collection: 'order-events',
        data: { ...eventBase, eventType: 'payment', paymentStatus: parsed.data.paymentStatus },
        overrideAccess: true,
        req,
      })
      orderEventIds.payment_status = (paymentEvent as { id: number | string }).id
    }

    const notificationKinds = [
      ...(parsed.data.status ? ['order_status' as const] : []),
      ...(parsed.data.paymentStatus ? ['payment_status' as const] : []),
    ]
    const notificationIds = await createOrderNotificationIntents(payload, updated, notificationKinds, parsed.data.reason, parsed.data.note, req, orderEventIds)
    await commitTransaction(req as PayloadRequest & { payload: Payload })
    for (const notificationId of notificationIds) await queueNotificationDelivery(payload, notificationId).catch(() => undefined)
    return Response.json({ order: updated }, { status: 200 })
  } catch (error) {
    await killTransaction(req as PayloadRequest & { payload: Payload }).catch(() => undefined)
    if (error instanceof OrderWorkflowError) return Response.json({ error: error.message }, { status: 400 })
    if (isNotFound(error)) return Response.json({ error: 'Order not found.' }, { status: 404 })
    return Response.json({ error: 'Could not update the order. Please try again.' }, { status: 500 })
  }
}
