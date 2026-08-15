import { getEmailRouting } from './email-config'
import { safeEmail } from './email-html'
import { createNotificationIntent, type NotificationIntent } from './notification-data'
import { notificationSubject } from './notification-delivery'
import type { NotificationKind } from '@/collections/Notifications'

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

export function orderNotificationPayload(order: unknown, reason?: string, note?: string): Record<string, unknown> {
  const source = record(order)
  const contact = record(source.contact)
  const items = Array.isArray(source.items) ? source.items.map((item) => {
    const row = record(item)
    return {
      productName: text(row.productName) || 'Product',
      variant: text(row.variant),
      quantity: Number(row.quantity) || 0,
      unitPrice: Number(row.unitPrice) || 0,
    }
  }) : []
  return {
    id: typeof source.id === 'number' || typeof source.id === 'string' ? source.id : undefined,
    orderNumber: text(source.orderNumber),
    contact: {
      firstName: text(contact.firstName),
      lastName: text(contact.lastName),
      email: safeEmail(contact.email),
    },
    items,
    subtotal: Number(source.subtotal) || 0,
    couponDiscount: Number(source.couponDiscount) || 0,
    shippingCost: Number(source.shippingCost) || 0,
    bkashFee: Number(source.bkashFee) || 0,
    total: Number(source.total) || 0,
    paymentMethod: text(source.paymentMethod),
    paymentStatus: text(source.paymentStatus),
    status: text(source.status),
    reason: text(reason),
    note: text(note),
  }
}

function orderNumber(payload: Record<string, unknown>): string {
  return text(payload.orderNumber) || 'unknown'
}

type OrderNotificationEventIds = Partial<Record<'order_status' | 'payment_status', number | string>>

export async function createOrderNotificationIntents(payloadClient: Parameters<typeof createNotificationIntent>[0], order: unknown, kinds: NotificationKind[], reason?: string, note?: string, req?: Parameters<typeof createNotificationIntent>[2], eventIds?: OrderNotificationEventIds): Promise<number[]> {
  const data = orderNotificationPayload(order, reason, note)
  const contact = record(data.contact)
  const customerEmail = safeEmail(contact.email)
  const routing = getEmailRouting()
  const created: number[] = []
  const source = record(order)

  for (const kind of kinds) {
    const recipient = kind === 'admin_new_order' ? routing.adminOrderEmail : customerEmail
    if (!recipient) continue
    const eventId = kind === 'order_status' || kind === 'payment_status' ? eventIds?.[kind] : undefined
    const eventKey = eventId !== undefined
      ? `order:${String(source.id)}:event:${String(eventId)}:${kind}`
      : kind === 'order_confirmation' || kind === 'admin_new_order'
      ? `order:${String(source.id)}:${kind}:created`
      : kind === 'order_status'
        ? `order:${String(source.id)}:status:${text(data.status) || 'unknown'}`
        : `order:${String(source.id)}:payment:${text(data.paymentStatus) || 'unknown'}`
    const intent: NotificationIntent = {
      eventKey,
      kind,
      recipient,
      ...(routing.replyTo ? { replyTo: routing.replyTo } : {}),
      subject: notificationSubject(kind, orderNumber(data)),
      payload: data,
      ...(source.customer !== undefined && (typeof source.customer === 'number' || typeof source.customer === 'string') ? { customer: source.customer } : {}),
      ...(source.id !== undefined && (typeof source.id === 'number' || typeof source.id === 'string') ? { order: source.id } : {}),
      ...(eventId !== undefined ? { orderEvent: eventId } : {}),
    }
    const result = await createNotificationIntent(payloadClient, intent, req)
    if (result.created && typeof result.id === 'number') created.push(result.id)
  }
  return created
}
