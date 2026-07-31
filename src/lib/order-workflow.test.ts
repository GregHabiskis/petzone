import { describe, expect, it } from 'vitest'
import { OrderWorkflowError, protectOrderMutation, validateOrderTransition } from './order-workflow'

const current = { status: 'confirmed' as const, paymentStatus: 'submitted' as const }

describe('order workflow rules', () => {
  it('allows only the next fulfillment state', () => {
    expect(() => validateOrderTransition(current, { status: 'processing' })).not.toThrow()
    expect(() => validateOrderTransition(current, { status: 'delivered' })).toThrow(OrderWorkflowError)
  })

  it('requires reasons for cancellation and failed or refunded payments', () => {
    expect(() => validateOrderTransition(current, { status: 'cancelled' })).toThrow('cancellation reason')
    expect(() => validateOrderTransition(current, { status: 'cancelled' }, 'Customer requested it')).not.toThrow()
    expect(() => validateOrderTransition(current, { paymentStatus: 'failed' })).toThrow('reason')
  })

  it('rejects direct order edits outside the controlled command context', async () => {
    const args = {
      data: { total: 1 },
      operation: 'update' as const,
      req: { context: {} },
    } as unknown as Parameters<typeof protectOrderMutation>[0]

    expect(() => protectOrderMutation(args)).toThrow('controlled workflow')
  })
})
