import { commitTransaction, createLocalReq, initTransaction, killTransaction, type Payload, type PayloadRequest } from 'payload'
import { createHash } from 'node:crypto'
import { acquireAdvisoryLocks } from './advisory-locks'
import { getEmailConfig } from './email-config'
import { sanitizeEmailDeliveryError } from './email-errors'
import { safeEmail } from './email-html'
import { adminOrderEmail, appointmentNotificationEmail, orderConfirmationEmail, orderStatusEmail, paymentStatusEmail, type OrderEmailData } from './email-templates'
import type { NotificationKind } from '@/collections/Notifications'

const STALE_PROCESSING_MS = 5 * 60_000
export const MAX_NOTIFICATION_ATTEMPTS = 4
export const NOTIFICATION_RETRY_DELAYS_MS = [2 * 60_000, 4 * 60_000, 8 * 60_000] as const

type NotificationDoc = {
  id: number | string
  eventKey: string
  kind: NotificationKind
  recipient: string
  replyTo?: string | null
  subject: string
  payload: Record<string, unknown>
  status: string
  attempts: number
  lastAttemptAt?: string | null
  nextAttemptAt?: string | null
}

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function numberValue(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function orderData(payload: Record<string, unknown>): OrderEmailData {
  const contact = payload.contact && typeof payload.contact === 'object' ? payload.contact as Record<string, unknown> : {}
  const rawItems = Array.isArray(payload.items) ? payload.items : []
  return {
    id: typeof payload.id === 'number' || typeof payload.id === 'string' ? payload.id : undefined,
    orderNumber: stringValue(payload.orderNumber) || 'Order',
    firstName: stringValue(contact.firstName),
    lastName: stringValue(contact.lastName),
    email: safeEmail(contact.email),
    items: rawItems.flatMap((item) => {
      if (!item || typeof item !== 'object') return []
      const row = item as Record<string, unknown>
      const productName = stringValue(row.productName)
      if (!productName) return []
      return [{ productName, variant: stringValue(row.variant), quantity: Math.max(1, numberValue(row.quantity)), unitPrice: numberValue(row.unitPrice) }]
    }),
    subtotal: numberValue(payload.subtotal),
    couponDiscount: numberValue(payload.couponDiscount),
    shippingCost: numberValue(payload.shippingCost),
    bkashFee: numberValue(payload.bkashFee),
    total: numberValue(payload.total),
    paymentMethod: stringValue(payload.paymentMethod) || 'unknown',
    paymentStatus: stringValue(payload.paymentStatus) || 'unknown',
    status: stringValue(payload.status) || 'unknown',
    reason: stringValue(payload.reason),
    note: stringValue(payload.note),
  }
}

function renderNotification(doc: NotificationDoc): { html: string; text: string } {
  switch (doc.kind) {
    case 'order_confirmation': return orderConfirmationEmail(orderData(doc.payload))
    case 'admin_new_order': return adminOrderEmail(orderData(doc.payload))
    case 'order_status': return orderStatusEmail(orderData(doc.payload))
    case 'payment_status': return paymentStatusEmail(orderData(doc.payload))
    case 'appointment_request': return appointmentNotificationEmail({
      ownerName: stringValue(doc.payload.ownerName) || 'Customer',
      contact: stringValue(doc.payload.contact) || 'Not provided',
      petName: stringValue(doc.payload.petName) || 'Pet',
      petType: stringValue(doc.payload.petType) || 'Other',
      age: stringValue(doc.payload.age),
      petWeight: stringValue(doc.payload.petWeight),
      reason: stringValue(doc.payload.reason) || 'Not provided',
    })
  }
}

function isFuture(value: string | null | undefined, now = Date.now()): boolean {
  const timestamp = value ? Date.parse(value) : Number.NaN
  return Number.isFinite(timestamp) && timestamp > now
}

function isFreshProcessing(value: string | null | undefined, now = Date.now()): boolean {
  const timestamp = value ? Date.parse(value) : Number.NaN
  return Number.isFinite(timestamp) && timestamp > now - STALE_PROCESSING_MS
}

function messageID(eventKey: string): string {
  return `<petzone-${createHash('sha256').update(eventKey).digest('hex')}@petzone.com.bd>`
}

async function claimNotification(payload: Payload, notificationId: number | string): Promise<NotificationDoc | null> {
  const req = await createLocalReq({}, payload)
  let startedTransaction = false
  let committed = false
  try {
    startedTransaction = await initTransaction(req)
    if (!startedTransaction) throw new Error('Notification delivery requires an independent database transaction.')

    await acquireAdvisoryLocks(payload, req, [`notification:${String(notificationId)}`])
    const doc = await payload.findByID({ collection: 'notifications', id: notificationId, depth: 0, overrideAccess: true, req }) as unknown as NotificationDoc
    const now = Date.now()
    const unavailable = !doc
      || doc.status === 'sent'
      || doc.status === 'suppressed'
      || doc.status === 'failed'
      || Number(doc.attempts || 0) >= MAX_NOTIFICATION_ATTEMPTS
      || isFuture(doc.nextAttemptAt, now)
      || (doc.status === 'processing' && isFreshProcessing(doc.lastAttemptAt, now))

    if (unavailable) {
      await commitTransaction(req as PayloadRequest & { payload: Payload })
      committed = true
      return null
    }

    const attempts = Number(doc.attempts || 0) + 1
    await payload.update({
      collection: 'notifications',
      id: doc.id,
      data: { status: 'processing', attempts, lastAttemptAt: new Date(now).toISOString() },
      overrideAccess: true,
      req,
    })
    await commitTransaction(req as PayloadRequest & { payload: Payload })
    committed = true
    return { ...doc, status: 'processing', attempts, lastAttemptAt: new Date(now).toISOString() }
  } catch (error) {
    if (startedTransaction && !committed) await killTransaction(req as PayloadRequest & { payload: Payload }).catch(() => undefined)
    throw error
  }
}

export async function deliverNotification(payload: Payload, notificationId: number | string): Promise<void> {
  getEmailConfig()
  const doc = await claimNotification(payload, notificationId)
  if (!doc) return

  try {
    const rendered = renderNotification(doc)
    const result = await payload.sendEmail({
      to: doc.recipient,
      ...(doc.replyTo ? { replyTo: doc.replyTo } : {}),
      messageId: messageID(doc.eventKey),
      subject: doc.subject,
      html: rendered.html,
      text: rendered.text,
    }) as { messageId?: string }
    await payload.update({ collection: 'notifications', id: doc.id, data: { status: 'sent', sentAt: new Date().toISOString(), providerMessageId: result?.messageId }, overrideAccess: true })
  } catch (error) {
    const deliveryError = sanitizeEmailDeliveryError(error)
    const terminal = doc.attempts >= MAX_NOTIFICATION_ATTEMPTS
    const retryDelay = NOTIFICATION_RETRY_DELAYS_MS[doc.attempts - 1] ?? NOTIFICATION_RETRY_DELAYS_MS.at(-1)!
    await payload.update({
      collection: 'notifications',
      id: doc.id,
      data: {
        status: terminal ? 'failed' : 'pending',
        nextAttemptAt: terminal ? null : new Date(Date.now() + retryDelay).toISOString(),
        errorCode: deliveryError.code,
      },
      overrideAccess: true,
    })
    throw deliveryError
  }
}

export async function deliverPendingNotifications(payload: Payload): Promise<void> {
  const now = new Date().toISOString()
  const staleBefore = new Date(Date.now() - 5 * 60_000).toISOString()
  const pending = await payload.find({
    collection: 'notifications',
    where: {
      or: [
        { and: [{ status: { equals: 'pending' } }, { or: [{ nextAttemptAt: { exists: false } }, { nextAttemptAt: { less_than_equal: now } }] }] },
        { and: [{ status: { equals: 'processing' } }, { lastAttemptAt: { less_than_equal: staleBefore } }] },
      ],
    },
    limit: 20,
    sort: 'createdAt',
    depth: 0,
    overrideAccess: true,
  })
  for (const notification of pending.docs) {
    await deliverNotification(payload, notification.id).catch(() => undefined)
  }
}

export function notificationSubject(kind: NotificationKind, orderNumber?: string): string {
  switch (kind) {
    case 'order_confirmation': return `Pet Zone order ${orderNumber || ''}`.trim()
    case 'admin_new_order': return `New Pet Zone order ${orderNumber || ''}`.trim()
    case 'payment_status': return `Pet Zone payment update ${orderNumber || ''}`.trim()
    case 'order_status': return `Pet Zone order update ${orderNumber || ''}`.trim()
    case 'appointment_request': return 'New Pet Zone vet appointment request'
  }
}
