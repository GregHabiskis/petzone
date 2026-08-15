// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getPayload: vi.fn(),
  auth: vi.fn(),
  findByID: vi.fn(),
  update: vi.fn(),
  create: vi.fn(),
  isSameOriginAdminRequest: vi.fn(),
  isProductCSVStaff: vi.fn(),
  readBoundedJson: vi.fn(),
  checkRateLimit: vi.fn(),
  rateLimitResponse: vi.fn(() => new Response(null, { status: 429 })),
  createLocalReq: vi.fn(async ({ user, context }) => ({ payload: null, user, context })),
  initTransaction: vi.fn(async () => true),
  commitTransaction: vi.fn(async () => undefined),
  killTransaction: vi.fn(async () => undefined),
  acquireAdvisoryLocks: vi.fn(async () => undefined),
  createOrderNotificationIntents: vi.fn(async () => []),
}))

vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', () => ({
  getPayload: mocks.getPayload,
  createLocalReq: mocks.createLocalReq,
  initTransaction: mocks.initTransaction,
  commitTransaction: mocks.commitTransaction,
  killTransaction: mocks.killTransaction,
}))
vi.mock('@/lib/admin-product-csv', () => ({
  isProductCSVStaff: mocks.isProductCSVStaff,
  isSameOriginAdminRequest: mocks.isSameOriginAdminRequest,
}))
vi.mock('@/lib/request-security', () => ({ readBoundedJson: mocks.readBoundedJson }))
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: mocks.checkRateLimit, rateLimitResponse: mocks.rateLimitResponse }))
vi.mock('@/lib/advisory-locks', () => ({ acquireAdvisoryLocks: mocks.acquireAdvisoryLocks }))
vi.mock('@/lib/order-notifications', () => ({ createOrderNotificationIntents: mocks.createOrderNotificationIntents }))

import { POST } from './route'

const staff = { id: 7, collection: 'users', role: 'editor' }
const order = { id: 12, status: 'confirmed', paymentStatus: 'submitted' }

function makeRequest(body: unknown) {
  return new Request('http://localhost/api/admin/orders/12', {
    method: 'POST',
    headers: { origin: 'http://localhost', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function setup() {
  const payload = { auth: mocks.auth, findByID: mocks.findByID, update: mocks.update, create: mocks.create }
  mocks.getPayload.mockResolvedValue(payload)
  mocks.auth.mockResolvedValue({ user: staff })
  mocks.isSameOriginAdminRequest.mockReturnValue(true)
  mocks.isProductCSVStaff.mockReturnValue(true)
  mocks.checkRateLimit.mockReturnValue({ allowed: true })
  mocks.readBoundedJson.mockImplementation(async (request: Request) => JSON.parse(await request.text()))
  mocks.findByID.mockResolvedValue(order)
  mocks.update.mockResolvedValue({ ...order, status: 'processing' })
  mocks.create.mockResolvedValue({ id: 99 })
  return payload
}

describe('POST /api/admin/orders/[id]', () => {
  beforeEach(() => vi.clearAllMocks())

  it('requires same-origin staff authentication', async () => {
    setup()
    mocks.isSameOriginAdminRequest.mockReturnValue(false)
    expect((await POST(makeRequest({ status: 'processing' }), { params: Promise.resolve({ id: '12' }) })).status).toBe(403)

    mocks.isSameOriginAdminRequest.mockReturnValue(true)
    mocks.isProductCSVStaff.mockReturnValue(false)
    mocks.auth.mockResolvedValue({ user: { id: 8, collection: 'customers' } })
    expect((await POST(makeRequest({ status: 'processing' }), { params: Promise.resolve({ id: '12' }) })).status).toBe(403)
  })

  it('rejects illegal transitions and missing reasons before writing', async () => {
    const payload = setup()
    const response = await POST(makeRequest({ status: 'shipped' }), { params: Promise.resolve({ id: '12' }) })

    expect(response.status).toBe(400)
    expect(payload.update).not.toHaveBeenCalled()
    expect(payload.create).not.toHaveBeenCalled()
  })

  it('cancels an order with a reason and appends a status event atomically', async () => {
    const payload = setup()
    mocks.update.mockResolvedValue({ ...order, status: 'cancelled' })

    const response = await POST(makeRequest({ status: 'cancelled', reason: 'Customer requested cancellation', note: 'Support ticket 42' }), {
      params: Promise.resolve({ id: '12' }),
    })

    expect(response.status).toBe(200)
    expect(mocks.acquireAdvisoryLocks).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ context: { orderCommand: true } }), ['order:12'])
    expect(payload.update).toHaveBeenCalledWith(expect.objectContaining({
      id: 12,
      data: { status: 'cancelled', cancellationReason: 'Customer requested cancellation' },
    }))
    expect(payload.create).toHaveBeenCalledWith(expect.objectContaining({
      collection: 'order-events',
      data: expect.objectContaining({
        eventType: 'status',
        status: 'cancelled',
        reason: 'Customer requested cancellation',
      }),
    }))
    expect(mocks.createOrderNotificationIntents).toHaveBeenCalledWith(
      payload,
      expect.objectContaining({ status: 'cancelled' }),
      ['order_status'],
      'Customer requested cancellation',
      'Support ticket 42',
      expect.objectContaining({ context: { orderCommand: true } }),
      { order_status: 99 },
    )
    expect(mocks.commitTransaction).toHaveBeenCalledTimes(1)
  })

  it('requires a reason for failed or refunded payments', async () => {
    setup()
    const failed = await POST(makeRequest({ paymentStatus: 'failed' }), { params: Promise.resolve({ id: '12' }) })
    expect(failed.status).toBe(400)

    setup()
    mocks.findByID.mockResolvedValue({ ...order, paymentStatus: 'verified' })
    const refunded = await POST(makeRequest({ paymentStatus: 'refunded', reason: 'Duplicate payment' }), { params: Promise.resolve({ id: '12' }) })
    expect(refunded.status).toBe(200)
    expect(mocks.commitTransaction).toHaveBeenCalledTimes(1)
  })
})
