import { commitTransaction, createLocalReq, initTransaction, killTransaction, type Payload, type PayloadRequest } from 'payload'
import { z } from 'zod'
import { getCustomerFromHeaders } from '@/lib/customer-session'
import { getPayloadClient } from '@/lib/payload-client'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { isSameSiteRequest, readBoundedJson } from '@/lib/request-security'
import { getEmailRouting } from '@/lib/email-config'
import { createNotificationIntent } from '@/lib/notification-data'
import { notificationSubject } from '@/lib/notification-delivery'
import { queueNotificationDelivery } from '@/lib/notification-job'

const schema = z.object({
  ownerName: z.string().trim().min(2).max(160),
  contact: z.string().trim().min(5).max(160),
  petName: z.string().trim().min(1).max(100),
  petType: z.enum(['Cat', 'Dog', 'Bird', 'Rabbit', 'Other']),
  age: z.string().trim().max(50).optional(),
  petWeight: z.string().trim().max(50).optional(),
  reason: z.string().trim().min(5).max(2000),
})

export async function POST(request: Request) {
  if (!isSameSiteRequest(request)) return Response.json({ error: 'Invalid request origin.' }, { status: 403 })

  const payload = await getPayloadClient('store-appointments')
  const user = await getCustomerFromHeaders(payload, request.headers)
  if (!user) return Response.json({ error: 'You must sign in before requesting an appointment.' }, { status: 401 })

  // Appointment-spam guard: 10 requests per hour per account.
  const limit = checkRateLimit(`appointments:${user.id}`, 10, 60 * 60_000)
  if (!limit.allowed) return rateLimitResponse(limit)

  const parsed = schema.safeParse(await readBoundedJson(request))
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors as Record<string, string[] | undefined>
    const firstField = Object.keys(fieldErrors)[0]
    const firstError = firstField ? (fieldErrors[firstField]?.[0] ?? 'Invalid value') : 'Invalid value'
    return Response.json({ error: firstError, issues: fieldErrors }, { status: 400 })
  }

  const req = await createLocalReq({ user }, payload)
  const startedTransaction = await initTransaction(req)
  if (!startedTransaction) return Response.json({ error: 'Could not save the request. Please try again.' }, { status: 500 })
  let appointment: { id: number | string; status?: string }
  let notificationId: number | string | undefined
  try {
    appointment = await payload.create({
      collection: 'appointments',
      data: { ...parsed.data, customer: user.id, status: 'requested' },
      overrideAccess: true,
      req,
    }) as unknown as { id: number | string; status?: string }
    const routing = getEmailRouting()
    const intent = await createNotificationIntent(payload, {
      eventKey: `appointment:${String(appointment.id)}:requested`,
      kind: 'appointment_request',
      recipient: routing.adminOrderEmail,
      ...(routing.replyTo ? { replyTo: routing.replyTo } : {}),
      subject: notificationSubject('appointment_request'),
      payload: parsed.data,
      customer: user.id,
    }, req)
    if (intent.created) notificationId = intent.id
    await commitTransaction(req as PayloadRequest & { payload: Payload })
  } catch {
    await killTransaction(req as PayloadRequest & { payload: Payload }).catch(() => undefined)
    return Response.json({ error: 'Could not save the request. Please try again.' }, { status: 500 })
  }
  if (notificationId !== undefined) await queueNotificationDelivery(payload, notificationId).catch(() => undefined)
  return Response.json({ id: appointment.id, status: appointment.status }, { status: 201 })
}
