import type { CollectionBeforeChangeHook } from 'payload'

export const ORDER_STATUSES = ['received', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'] as const
export const PAYMENT_STATUSES = ['pending', 'submitted', 'verified', 'failed', 'refunded'] as const

export type OrderStatus = (typeof ORDER_STATUSES)[number]
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number]

type OrderState = {
  status: OrderStatus
  paymentStatus: PaymentStatus
}

const STATUS_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  received: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
}

const PAYMENT_TRANSITIONS: Record<PaymentStatus, readonly PaymentStatus[]> = {
  pending: ['submitted', 'verified', 'failed'],
  submitted: ['verified', 'failed'],
  verified: ['refunded'],
  failed: ['submitted'],
  refunded: [],
}

export class OrderWorkflowError extends Error {}

export function validateOrderTransition(
  current: OrderState,
  next: { status?: OrderStatus; paymentStatus?: PaymentStatus },
  reason?: string,
): void {
  if (!next.status && !next.paymentStatus) throw new OrderWorkflowError('An order status or payment status is required.')

  if (next.status) {
    if (next.status === current.status) throw new OrderWorkflowError('The order already has that status.')
    if (!STATUS_TRANSITIONS[current.status].includes(next.status)) {
      throw new OrderWorkflowError(`Cannot move an order from ${current.status} to ${next.status}.`)
    }
    if (next.status === 'cancelled' && !reason) {
      throw new OrderWorkflowError('A cancellation reason is required.')
    }
  }

  if (next.paymentStatus) {
    if (next.paymentStatus === current.paymentStatus) throw new OrderWorkflowError('The order already has that payment status.')
    if (!PAYMENT_TRANSITIONS[current.paymentStatus].includes(next.paymentStatus)) {
      throw new OrderWorkflowError(`Cannot move payment from ${current.paymentStatus} to ${next.paymentStatus}.`)
    }
    if ((next.paymentStatus === 'failed' || next.paymentStatus === 'refunded') && !reason) {
      throw new OrderWorkflowError('A reason is required for failed or refunded payment status.')
    }
  }
}

const CONTROLLED_ORDER_FIELDS = new Set([
  'status',
  'paymentStatus',
  'cancellationReason',
  'paymentFailureReason',
  'refundReason',
  'stockRestored',
  'stockRestoredAt',
])

/** Prevent internal callers from turning the order document into an editable record. */
type WorkflowOrder = { id: number | string; [key: string]: unknown }

function valuesMatch(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false
  try {
    return JSON.stringify(left) === JSON.stringify(right)
  } catch {
    return false
  }
}

export const protectOrderMutation: CollectionBeforeChangeHook<WorkflowOrder> = ({ data, operation, originalDoc, req }) => {
  if (operation === 'create') return data
  if (!req.context?.orderCommand) throw new OrderWorkflowError('Orders can only change through the controlled workflow.')

  for (const key of Object.keys(data)) {
    if (!CONTROLLED_ORDER_FIELDS.has(key) && !valuesMatch(data[key], originalDoc?.[key])) throw new OrderWorkflowError(`Order field ${key} is immutable.`)
  }

  return data
}
