// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createOrderNotificationIntents } from './order-notifications'

const mocks = vi.hoisted(() => ({
  createNotificationIntent: vi.fn(),
}))

vi.mock('./notification-data', () => ({ createNotificationIntent: mocks.createNotificationIntent }))

describe('order notification intents', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('ADMIN_ORDER_EMAIL', 'admin@example.com')
    vi.stubEnv('EMAIL_FROM_ADDRESS', 'order@petzone.com.bd')
    mocks.createNotificationIntent.mockResolvedValue({ id: 1, created: true })
  })

  it('uses the persisted order event ID for transition idempotency and relationship tracking', async () => {
    const payload = {
      id: 12,
      orderNumber: 'PZ-12',
      customer: 7,
      contact: { firstName: 'Test', email: 'customer@example.com' },
      status: 'failed',
      paymentStatus: 'failed',
      items: [],
      subtotal: 100,
      couponDiscount: 0,
      shippingCost: 50,
      bkashFee: 0,
      total: 150,
      paymentMethod: 'bkash',
    }

    await createOrderNotificationIntents(
      {} as never,
      payload,
      ['payment_status'],
      'Gateway rejected payment',
      undefined,
      undefined,
      { payment_status: 88 },
    )

    expect(mocks.createNotificationIntent).toHaveBeenCalledWith({}, expect.objectContaining({
      eventKey: 'order:12:event:88:payment_status',
      orderEvent: 88,
      order: 12,
      customer: 7,
    }), undefined)
  })

  it('keeps creation notifications keyed to the order creation event', async () => {
    await createOrderNotificationIntents(
      {} as never,
      { id: 12, orderNumber: 'PZ-12', contact: { email: 'customer@example.com' }, items: [] },
      ['order_confirmation', 'admin_new_order'],
    )

    expect(mocks.createNotificationIntent).toHaveBeenNthCalledWith(1, {}, expect.objectContaining({ eventKey: 'order:12:order_confirmation:created' }), undefined)
    expect(mocks.createNotificationIntent).toHaveBeenNthCalledWith(2, {}, expect.objectContaining({ eventKey: 'order:12:admin_new_order:created' }), undefined)
  })

  it('creates one customer and one staff intent for a newly accepted order', async () => {
    await createOrderNotificationIntents(
      {} as never,
      { id: 12, orderNumber: 'PZ-12', customer: 7, contact: { email: 'customer@example.com' }, items: [] },
      ['order_confirmation', 'admin_new_order'],
    )
    expect(mocks.createNotificationIntent).toHaveBeenCalledTimes(2)
    expect(mocks.createNotificationIntent.mock.calls.map(([, intent]) => intent.kind)).toEqual(['order_confirmation', 'admin_new_order'])
  })

  it('keeps lifecycle event keys stable for duplicate event delivery', async () => {
    await createOrderNotificationIntents(
      {} as never,
      { id: 12, orderNumber: 'PZ-12', contact: { email: 'customer@example.com' }, status: 'shipped', paymentStatus: 'verified', items: [] },
      ['order_status'],
      undefined,
      undefined,
      undefined,
      { order_status: 99 },
    )
    expect(mocks.createNotificationIntent).toHaveBeenCalledWith({}, expect.objectContaining({ eventKey: 'order:12:event:99:order_status' }), undefined)
  })
})
