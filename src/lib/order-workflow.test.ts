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

  it('allows controlled transitions when immutable fields are unchanged', () => {
    const originalDoc = {
      id: 12,
      orderNumber: 'PZ-TEST',
      total: 75,
      contact: { firstName: 'Test', lastName: 'Customer' },
      status: 'received',
      paymentStatus: 'pending',
    }
    const args = {
      data: { ...originalDoc, status: 'cancelled', cancellationReason: 'Test cleanup' },
      originalDoc,
      operation: 'update' as const,
      req: { context: { orderCommand: true } },
    } as unknown as Parameters<typeof protectOrderMutation>[0]

    expect(() => protectOrderMutation(args)).not.toThrow()
  })

  it('still rejects immutable fields changed inside a controlled transition', () => {
    const args = {
      data: { orderNumber: 'PZ-CHANGED', status: 'cancelled' },
      originalDoc: { orderNumber: 'PZ-ORIGINAL', status: 'received' },
      operation: 'update' as const,
      req: { context: { orderCommand: true } },
    } as unknown as Parameters<typeof protectOrderMutation>[0]

    expect(() => protectOrderMutation(args)).toThrow('orderNumber is immutable')
  })

  it('rejects same-state and unrelated workflow changes before notification creation', () => {
    expect(() => validateOrderTransition(current, { status: 'confirmed' })).toThrow('already has that status')
    expect(() => validateOrderTransition(current, {})).toThrow('required')
  })

  it('allows payment and fulfillment transitions independently', () => {
    expect(() => validateOrderTransition(current, { paymentStatus: 'verified' })).not.toThrow()
    expect(() => validateOrderTransition(current, { status: 'processing' })).not.toThrow()
    expect(() => validateOrderTransition({ status: 'shipped', paymentStatus: 'verified' }, { status: 'delivered' })).not.toThrow()
  })
})
