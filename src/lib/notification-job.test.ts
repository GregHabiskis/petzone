// @vitest-environment node

import { describe, expect, it, vi } from 'vitest'
import { beforeFlushNotificationSchedule, notificationTasks, NOTIFICATION_QUEUE } from './notification-job'

describe('notification job scheduling', () => {
  it('recovers stale scheduled flush jobs before allowing the next schedule', async () => {
    const update = vi.fn(async () => undefined)
    const defaultBeforeSchedule = vi.fn(async () => ({ shouldSchedule: true }))
    const req = {
      payload: {
        find: vi.fn(async () => ({ docs: [{ id: 42 }] })),
        update,
      },
    }

    const result = await beforeFlushNotificationSchedule!({
      defaultBeforeSchedule,
      jobStats: {} as never,
      queueable: { scheduleConfig: { cron: '* * * * *', queue: 'emails' } } as never,
      req: req as never,
    })

    expect(result).toEqual({ shouldSchedule: true })
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      collection: 'payload-jobs',
      id: 42,
      data: expect.objectContaining({ processing: false, hasError: true }),
    }))
    expect(defaultBeforeSchedule).toHaveBeenCalledOnce()
  })

  it('uses the outbox retry budget instead of Payload task retries', () => {
    const send = notificationTasks.find((task) => task.slug === 'send-notification')
    const flush = notificationTasks.find((task) => task.slug === 'flush-notifications')
    expect(send?.retries).toEqual({ attempts: 0 })
    expect(flush?.retries).toEqual({ attempts: 0 })
    expect(flush?.schedule?.[0]).toMatchObject({ queue: NOTIFICATION_QUEUE, cron: '* * * * *' })
  })
})
