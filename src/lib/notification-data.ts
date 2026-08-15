import type { Payload, PayloadRequest } from 'payload'
import type { NotificationKind } from '@/collections/Notifications'
import { acquireAdvisoryLocks } from './advisory-locks'

export type NotificationPayload = Record<string, unknown>

export type NotificationIntent = {
  eventKey: string
  kind: NotificationKind
  recipient: string
  replyTo?: string
  subject: string
  payload: NotificationPayload
  customer?: number | string
  order?: number | string
  orderEvent?: number | string
}

function safeString(value: unknown, max = 4000): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed ? trimmed.slice(0, max) : undefined
}

function safeNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return undefined
  if (typeof value === 'string') return safeString(value)
  if (typeof value === 'number') return safeNumber(value)
  if (typeof value === 'boolean') return value
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) return value.slice(0, 100).map((entry) => sanitizeValue(entry, depth + 1))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).slice(0, 100).flatMap(([key, entry]) => {
      const normalizedKey = key.replaceAll('_', '').replaceAll('-', '').toLowerCase()
      if (
        ['password', 'token', 'resetpasswordtoken', 'verificationtoken', 'hash', 'salt', 'bkashtransactionid', 'bkashnumber'].includes(normalizedKey)
        || /^(?:auth|access|reset|verify|verification).*token$/.test(normalizedKey)
      ) return []
      const sanitized = sanitizeValue(entry, depth + 1)
      return sanitized === undefined ? [] : [[key, sanitized]]
    }))
  }
  return undefined
}

export function sanitizeNotificationPayload(payload: NotificationPayload): NotificationPayload {
  return sanitizeValue(payload) as NotificationPayload
}

export async function createNotificationIntent(
  payload: Payload,
  intent: NotificationIntent,
  req?: PayloadRequest,
): Promise<{ id: number | string; created: boolean }> {
  if (req) await acquireAdvisoryLocks(payload, req, [`notification-event:${intent.eventKey}`])

  const existing = await payload.find({
    collection: 'notifications',
    where: { eventKey: { equals: intent.eventKey } },
    limit: 1,
    overrideAccess: true,
    ...(req ? { req } : {}),
  })
  if (existing.totalDocs) return { id: existing.docs[0].id, created: false }

  try {
    const { customer, order, orderEvent, ...baseIntent } = intent
    const created = await payload.create({
      collection: 'notifications',
      data: {
        ...baseIntent,
        ...(customer !== undefined ? { customer: typeof customer === 'string' ? Number(customer) : customer } : {}),
        ...(order !== undefined ? { order: typeof order === 'string' ? Number(order) : order } : {}),
        ...(orderEvent !== undefined ? { orderEvent: typeof orderEvent === 'string' ? Number(orderEvent) : orderEvent } : {}),
        payload: sanitizeNotificationPayload(intent.payload),
        channel: 'email',
        templateKey: intent.kind,
        policy: 'transactional',
        status: 'pending',
        attempts: 0,
      },
      overrideAccess: true,
      ...(req ? { req } : {}),
    })
    return { id: created.id, created: true }
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : ''
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : ''
    if (!req && (code === '23505' || message.includes('unique') || message.includes('duplicate'))) {
      const replay = await payload.find({
        collection: 'notifications',
        where: { eventKey: { equals: intent.eventKey } },
        limit: 1,
        overrideAccess: true,
        ...(req ? { req } : {}),
      })
      if (replay.totalDocs) return { id: replay.docs[0].id, created: false }
    }
    throw error
  }
}

export async function createAndQueueNotificationIntent(
  payload: Payload,
  intent: NotificationIntent,
  queue: (id: number | string) => Promise<void>,
  req?: PayloadRequest,
): Promise<{ id: number | string; created: boolean }> {
  const result = await createNotificationIntent(payload, intent, req)
  if (result.created) await queue(result.id)
  return result
}

export async function queueNewNotificationIntents(
  payload: Payload,
  ids: Array<number | string>,
  queue: (id: number | string) => Promise<void>,
): Promise<void> {
  // Queueing happens after the surrounding transaction commits. If the queue
  // call is unavailable, the minute-based flush task will recover the intent.
  for (const id of ids) await queue(id).catch(() => undefined)
}
