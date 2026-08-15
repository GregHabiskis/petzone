import type { Payload, TaskConfig, TaskHandler } from 'payload'
import { deliverNotification, deliverPendingNotifications } from './notification-delivery'
import { sanitizeNotificationWorkerError } from './email-errors'

export const NOTIFICATION_QUEUE = 'emails'
export const NOTIFICATION_FLUSH_CRON = '* * * * *'
export const NOTIFICATION_QUEUE_JOB_STALE_MS = 15 * 60_000
type BeforeFlushSchedule = NonNullable<NonNullable<TaskConfig<'flush-notifications'>['schedule']>[number]['hooks']>['beforeSchedule']

export const sendNotificationTask: TaskHandler<'send-notification'> = async ({ input, req }) => {
  try {
    await deliverNotification(req.payload, input.notificationId)
    return { output: { sent: true } }
  } catch (error) {
    throw sanitizeNotificationWorkerError(error)
  }
}

export const flushNotificationsTask: TaskHandler<'flush-notifications'> = async ({ req }) => {
  try {
    await deliverPendingNotifications(req.payload)
    return { output: { processed: true } }
  } catch (error) {
    throw sanitizeNotificationWorkerError(error)
  }
}

export const beforeFlushNotificationSchedule: BeforeFlushSchedule = async ({ defaultBeforeSchedule, jobStats, queueable, req }) => {
  const staleBefore = new Date(Date.now() - NOTIFICATION_QUEUE_JOB_STALE_MS).toISOString()
  const staleJobs = await req.payload.find({
    collection: 'payload-jobs',
    where: {
      and: [
        { taskSlug: { equals: 'flush-notifications' } },
        { queue: { equals: NOTIFICATION_QUEUE } },
        { processing: { equals: true } },
        { updatedAt: { less_than_equal: staleBefore } },
      ],
    },
    limit: 10,
    depth: 0,
    overrideAccess: true,
  })
  for (const job of staleJobs.docs) {
    await req.payload.update({
      collection: 'payload-jobs',
      id: job.id,
      data: {
        processing: false,
        hasError: true,
        error: { name: 'StaleNotificationWorkerJob', message: 'Recovered by the notification outbox scheduler.' },
      },
      overrideAccess: true,
    })
  }
  return defaultBeforeSchedule({ defaultBeforeSchedule, jobStats, queueable, req })
}

export const notificationTasks: Array<TaskConfig<'send-notification'> | TaskConfig<'flush-notifications'>> = [
  {
    slug: 'send-notification',
    handler: sendNotificationTask,
    // Notification rows own the delivery retry budget. Payload retries would
    // multiply SMTP attempts and can bypass nextAttemptAt.
    retries: { attempts: 0 },
    inputSchema: [{ name: 'notificationId', type: 'text', required: true }],
  },
  {
    slug: 'flush-notifications',
    handler: flushNotificationsTask,
    schedule: [{ cron: NOTIFICATION_FLUSH_CRON, queue: NOTIFICATION_QUEUE, hooks: { beforeSchedule: beforeFlushNotificationSchedule } }],
    retries: { attempts: 0 },
  },
]

export async function queueNotificationDelivery(payload: Payload, notificationId: number | string): Promise<void> {
  await payload.jobs.queue({
    task: 'send-notification',
    input: { notificationId: String(notificationId) },
    queue: NOTIFICATION_QUEUE,
    overrideAccess: true,
  })
}
