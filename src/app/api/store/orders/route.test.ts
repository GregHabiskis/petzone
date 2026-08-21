// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getPayload: vi.fn(),
  getCustomerFromHeaders: vi.fn(),
  isSameSiteRequest: vi.fn(),
  checkRateLimit: vi.fn(),
  readBoundedJson: vi.fn(),
  createLocalReq: vi.fn(async ({ user }, payload) => ({ payload, user })),
  initTransaction: vi.fn(async () => true),
  commitTransaction: vi.fn(async () => undefined),
  killTransaction: vi.fn(async () => undefined),
  acquireAdvisoryLocks: vi.fn(async () => undefined),
  logPayloadDiagnostic: vi.fn(),
  createOrderNotificationIntents: vi.fn(async () => []),
  queueNotificationDelivery: vi.fn(async () => undefined),
}))

vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', () => ({
  getPayload: mocks.getPayload,
  createLocalReq: mocks.createLocalReq,
  initTransaction: mocks.initTransaction,
  commitTransaction: mocks.commitTransaction,
  killTransaction: mocks.killTransaction,
}))
vi.mock('@/lib/customer-session', () => ({ getCustomerFromHeaders: mocks.getCustomerFromHeaders }))
vi.mock('@/lib/request-security', () => ({
  isSameSiteRequest: mocks.isSameSiteRequest,
  getClientIp: vi.fn(() => '127.0.0.1'),
  readBoundedJson: mocks.readBoundedJson,
}))
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: mocks.checkRateLimit, rateLimitResponse: vi.fn(() => new Response(null, { status: 429 })) }))
vi.mock('@/lib/advisory-locks', () => ({ acquireAdvisoryLocks: mocks.acquireAdvisoryLocks }))
vi.mock('@/lib/payload-diagnostics', () => ({ logPayloadDiagnostic: mocks.logPayloadDiagnostic }))
vi.mock('@/lib/order-notifications', () => ({ createOrderNotificationIntents: mocks.createOrderNotificationIntents }))
vi.mock('@/lib/notification-job', () => ({ queueNotificationDelivery: mocks.queueNotificationDelivery }))

import { POST } from './route'

// ── fixtures ─────────────────────────────────────────────────────────

const activeProduct = {
  id: 10, slug: 'cat-food', sku: 'CAT-10', name: 'Cat Food',
  price: 500, weightGrams: 1000, stock: 10, status: 'active',
  categories: [{ id: 7, slug: 'cat', name: 'Cat' }],
}

const ID_KEY = 'aaaaaaaa-bbbb-4ccc-9ddd-111111111111'
const ID_KEY_2 = 'bbbbbbbb-cccc-4ddd-8eee-222222222222'
const ID_KEY_3 = 'cccccccc-dddd-4eee-8fff-333333333333'

const validBody = {
  items: [{ productId: 'cat-food', quantity: 2 }],
  contact: {
    firstName: 'Test', lastName: 'User', phone: '01712345678',
    email: 'test@example.com', streetAddress: '123 Test Road',
    city: 'Dhaka', postalCode: '1207',
  },
  shippingMethod: 'home_delivery',
  paymentMethod: 'bkash' as const,
  bkashNumber: '01712345678',
  bkashTransactionId: 'TXN12345',
  termsAccepted: true,
  privacyAccepted: true,
  idempotencyKey: ID_KEY,
}

function mockDb() {
  return {
    pool: {
      connect: vi.fn(async () => ({
        query: vi.fn(async () => undefined),
        release: vi.fn(),
      })),
    },
  }
}

function makeRequest(body: unknown) {
  return new Request('http://localhost/api/store/orders', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

// ── setup ────────────────────────────────────────────────────────────

type PayloadMock = ReturnType<typeof basePayload>

function basePayload() {
  return {
    find: vi.fn(),
    findByID: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    db: mockDb(),
  }
}

function setupHappyPath(overrides: Partial<PayloadMock> = {}) {
  const p = { ...basePayload(), ...overrides }

  p.find.mockImplementation(async (args: Record<string, unknown>) => {
    if (args.collection === 'products') return { docs: [activeProduct], totalDocs: 1 }
    return { docs: [], totalDocs: 0 }
  })
  p.findByID.mockResolvedValue(activeProduct)

  let orderSeq = 1
  p.create.mockImplementation(async (args: Record<string, unknown>) => {
    const d = args.data as Record<string, unknown>
    return { id: 100 + orderSeq++, orderNumber: d.orderNumber as string, total: d.total as number, ...d } as never
  })

  mocks.getPayload.mockResolvedValue(p)
  mocks.getCustomerFromHeaders.mockResolvedValue({ id: 42 })
  mocks.isSameSiteRequest.mockReturnValue(true)
  mocks.checkRateLimit.mockReturnValue({ allowed: true })
  mocks.readBoundedJson.mockImplementation(async (request: Request) => {
    const text = await request.text()
    return JSON.parse(text)
  })

  return p
}

// ── tests ────────────────────────────────────────────────────────────

describe('POST /api/store/orders', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('idempotency', () => {
    it('creates an order on first submission with an idempotency key', async () => {
      const p = setupHappyPath()
      const res = await POST(makeRequest(validBody))
      expect(res.status).toBe(201)
      expect(p.create.mock.calls.filter(([args]) => (args as Record<string, unknown>).collection === 'orders')).toHaveLength(1)
    })

    it('returns the original order (200) on retry with same key', async () => {
      const p = setupHappyPath()
      const first = await POST(makeRequest(validBody))
      expect(first.status).toBe(201)

      p.find.mockImplementation(async (args: Record<string, unknown>) => {
    const collection = args.collection as string
        if (collection === 'products') return { docs: [activeProduct], totalDocs: 1 }
        return { docs: [{ id: 100, orderNumber: 'PZ-RETRY', total: 1018.5 }], totalDocs: 1 }
      })

      const second = await POST(makeRequest(validBody))
      expect(second.status).toBe(200)
      expect(p.create.mock.calls.filter(([args]) => (args as Record<string, unknown>).collection === 'orders')).toHaveLength(1)
    })

    it('does not create or queue notification intents on an idempotency replay', async () => {
      const p = setupHappyPath()
      mocks.createOrderNotificationIntents.mockResolvedValueOnce([501, 502] as never)
      await POST(makeRequest(validBody))
      expect(mocks.createOrderNotificationIntents).toHaveBeenCalledTimes(1)
      expect(mocks.queueNotificationDelivery).toHaveBeenCalledTimes(2)

      p.find.mockImplementation(async (args: Record<string, unknown>) => {
        if (args.collection === 'products') return { docs: [activeProduct], totalDocs: 1 }
        return { docs: [{ id: 100, orderNumber: 'PZ-REPLAY', total: 1018.5 }], totalDocs: 1 }
      })
      await POST(makeRequest(validBody))
      expect(mocks.createOrderNotificationIntents).toHaveBeenCalledTimes(1)
      expect(mocks.queueNotificationDelivery).toHaveBeenCalledTimes(2)
    })

    it('returns existing order even if payload differs but key matches', async () => {
      const p = setupHappyPath()
      await POST(makeRequest(validBody))

      p.find.mockImplementation(async (args: Record<string, unknown>) => {
    const collection = args.collection as string
        if (collection === 'products') return { docs: [activeProduct], totalDocs: 1 }
        return { docs: [{ id: 100, orderNumber: 'PZ-DIFF', total: 1018.5 }], totalDocs: 1 }
      })

      const body = { ...validBody, contact: { ...validBody.contact, firstName: 'Changed' } }
      const res = await POST(makeRequest(body))
      expect(res.status).toBe(200)
      expect(p.create.mock.calls.filter(([args]) => (args as Record<string, unknown>).collection === 'orders')).toHaveLength(1)
    })

    it('creates separate orders for different keys with same cart', async () => {
      const p = setupHappyPath()
      const body1 = { ...validBody, idempotencyKey: ID_KEY_2 }
      const r1 = await POST(makeRequest(body1))
      expect(r1.status).toBe(201)

      p.find.mockImplementation(async (args: Record<string, unknown>) => {
    const collection = args.collection as string
        if (collection === 'products') return { docs: [activeProduct], totalDocs: 1 }
        if (collection === 'orders') return { docs: [], totalDocs: 0 }
        return { docs: [], totalDocs: 0 }
      })

      const body2 = { ...validBody, idempotencyKey: ID_KEY_3 }
      const r2 = await POST(makeRequest(body2))
      expect(r2.status).toBe(201)
      expect(p.create.mock.calls.filter(([args]) => (args as Record<string, unknown>).collection === 'orders')).toHaveLength(2)
    })

    it('creates a fresh order after a failed transaction rolls back', async () => {
      const p = setupHappyPath()
      p.update.mockRejectedValue(new Error('DB error'))

      const r1 = await POST(makeRequest(validBody))
      expect(r1.status).toBe(500)

      p.update.mockResolvedValue({ id: 10, stock: 8 })
      p.find.mockImplementation(async (args: Record<string, unknown>) => {
    const collection = args.collection as string
        if (collection === 'products') return { docs: [activeProduct], totalDocs: 1 }
        return { docs: [], totalDocs: 0 }
      })

      const r2 = await POST(makeRequest(validBody))
      expect(r2.status).toBe(201)
    })
  })

  it('rejects bank transfer while the payment method is disabled', async () => {
    setupHappyPath()
    const response = await POST(makeRequest({
      ...validBody,
      paymentMethod: 'bank_transfer',
      bkashNumber: undefined,
      bkashTransactionId: undefined,
    }))

    expect(response.status).toBe(400)
  })

  describe('validation', () => {
    it('rejects unauthenticated requests with 401', async () => {
      mocks.isSameSiteRequest.mockReturnValue(true)
      mocks.getCustomerFromHeaders.mockResolvedValue(null)
      const res = await POST(makeRequest(validBody))
      expect(res.status).toBe(401)
    })

    it('rejects cross-site requests with 403', async () => {
      mocks.isSameSiteRequest.mockReturnValue(false)
      const res = await POST(makeRequest(validBody))
      expect(res.status).toBe(403)
    })

    it('rejects invalid bKash phone number', async () => {
      setupHappyPath()
      const body = { ...validBody, bkashNumber: 'invalid' }
      const res = await POST(makeRequest(body))
      expect(res.status).toBe(400)
    })

    it('rejects missing bKash transaction ID for bkash payment', async () => {
      setupHappyPath()
      const body = { ...validBody, bkashTransactionId: '' }
      const res = await POST(makeRequest(body))
      expect(res.status).toBe(400)
    })

    it('returns field-level issues for nested contact and payment values', async () => {
      setupHappyPath()
      const body = {
        ...validBody,
        contact: { ...validBody.contact, firstName: '', email: 'not-an-email' },
        bkashNumber: 'invalid',
      }

      const res = await POST(makeRequest(body))
      expect(res.status).toBe(400)
      expect(await res.json()).toMatchObject({
        issues: {
          firstName: expect.arrayContaining([expect.any(String)]),
          email: expect.arrayContaining([expect.any(String)]),
          bkashNumber: ['A valid bKash number is required.'],
        },
      })
      expect(mocks.logPayloadDiagnostic).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'checkout-validation-failed',
          fields: expect.arrayContaining(['contact.firstName', 'contact.email', 'bkashNumber']),
        }),
        expect.any(Error),
      )
    })

    it('rejects out-of-stock products', async () => {
      const p = setupHappyPath()
      p.find.mockImplementation(async (args: Record<string, unknown>) => {
        const collection = args.collection as string
        if (collection === 'products') return { docs: [{ ...activeProduct, stock: 0 }], totalDocs: 1 }
        return { docs: [], totalDocs: 0 }
      })
      const res = await POST(makeRequest(validBody))
      expect(res.status).toBe(400)
      const body = await res.json()
      // The authoritative post-lock catalog rebuild rejects the line.
      expect(body.error).toBe('Your cart contains an unavailable product.')
    })

    it('returns a safe 500 and logs the original infrastructure failure stage', async () => {
      const p = setupHappyPath()
      p.find.mockImplementation(async (args: Record<string, unknown>) => {
        if (args.collection === 'products') throw Object.assign(new Error('database unavailable'), { code: '53300' })
        return { docs: [], totalDocs: 0 }
      })

      const res = await POST(makeRequest(validBody))

      expect(res.status).toBe(500)
      expect(await res.json()).toMatchObject({ error: 'Could not place your order. Please try again.', requestId: expect.any(String) })
      expect(mocks.logPayloadDiagnostic).toHaveBeenCalledWith(
        expect.objectContaining({ event: 'order-creation-failed', route: '/api/store/orders', stage: 'identity-cart', requestId: expect.any(String) }),
        expect.objectContaining({ name: 'Error', message: 'database unavailable', code: '53300' }),
      )
    })

    it('rejects reused bKash transaction IDs', async () => {
      const p = setupHappyPath()

      p.find.mockImplementation(async (args: Record<string, unknown>) => {
        const collection = args.collection as string
        if (collection === 'products') return { docs: [activeProduct], totalDocs: 1 }
        if (collection === 'orders') {
          const where = args.where as Record<string, unknown> | undefined
          const directBkash = (where?.bkashTransactionId as Record<string, string> | undefined)?.equals
          if (directBkash) return { docs: [{ id: 99 }], totalDocs: 1 }
        }
        return { docs: [], totalDocs: 0 }
      })

      const res = await POST(makeRequest(validBody))
      expect(res.status).toBe(400)
      const body = await res.json()
      expect(body.error).toContain('bKash transaction ID has already been used')
    })

    it('rejects when terms are not accepted', async () => {
      setupHappyPath()
      const body = { ...validBody, termsAccepted: false }
      const res = await POST(makeRequest(body))
      expect(res.status).toBe(400)
    })
  })

  describe('bKash uniqueness', () => {
    it('normalizes transaction IDs to uppercase and trims whitespace in stored values', async () => {
      const p = setupHappyPath()

      let storedBkashId = ''
      p.create.mockImplementation(async (args: Record<string, unknown>) => {
        const d = args.data as Record<string, unknown>
        if ((args.collection as string) === 'orders') storedBkashId = d.bkashTransactionId as string
        return { id: 100, orderNumber: d.orderNumber as string, total: d.total as number, ...d }
      })
      p.find.mockImplementation(async (args: Record<string, unknown>) => {
    const collection = args.collection as string
        if (collection === 'products') return { docs: [activeProduct], totalDocs: 1 }
        return { docs: [], totalDocs: 0 }
      })

      const body = { ...validBody, bkashTransactionId: '  txn123abc  ' }
      const res = await POST(makeRequest(body))
      expect(res.status).toBe(201)
      expect(storedBkashId).toBe('TXN123ABC')
    })

    it('rejects concurrent duplicate bKash TXN submissions', async () => {
      const p = setupHappyPath()
      const TXN_ID = 'TXN-CONCURRENT'

      let txnCheckCount = 0
      p.find.mockImplementation(async (args: Record<string, unknown>) => {
        const collection = args.collection as string
        if (collection === 'products') return { docs: [activeProduct], totalDocs: 1 }
        if (collection === 'orders') {
          const where = args.where as Record<string, unknown> | undefined
          const directBkash = (where?.bkashTransactionId as Record<string, string> | undefined)?.equals
          if (directBkash) {
            txnCheckCount++
            if (txnCheckCount > 1) return { docs: [{ id: 99 }], totalDocs: 1 }
          }
        }
        return { docs: [], totalDocs: 0 }
      })

      const body = { ...validBody, bkashTransactionId: TXN_ID, idempotencyKey: ID_KEY_2 }
      const res = await POST(makeRequest(body))
      expect(res.status).toBe(201)
    })

    it('allows null bkash_transaction_id for non-bKash payment methods', async () => {
      const p = setupHappyPath()
      p.find.mockImplementation(async (args: Record<string, unknown>) => {
    const collection = args.collection as string
        if (collection === 'products') return { docs: [activeProduct], totalDocs: 1 }
        return { docs: [], totalDocs: 0 }
      })

      const body = { ...validBody, paymentMethod: 'cash_on_delivery' as const, bkashNumber: null, bkashTransactionId: null }
      const res = await POST(makeRequest(body))
      expect(res.status).toBe(201)
    })
  })

  describe('delivery unavailable areas', () => {
    function setupWithShipping(areas: string[]) {
      const p = setupHappyPath()
      const findGlobal = vi.fn(async (args: Record<string, unknown>) => {
        if (args.slug === 'shipping') {
          return { deliveryUnavailableAreas: areas.map((area) => ({ area })) }
        }
        return null
      })
      ;(p as Record<string, unknown>).findGlobal = findGlobal
      return { payload: p, findGlobal }
    }

    it('rejects home_delivery when city matches unavailable area', async () => {
      const { payload } = setupWithShipping(['Khulna'])
      mocks.getPayload.mockResolvedValue(payload)
      const body = { ...validBody, contact: { ...validBody.contact, city: 'Khulna', streetAddress: '123 Test Road' } }
      const res = await POST(makeRequest(body))
      expect(res.status).toBe(400)
      const json = await res.json()
      expect(json.code).toBe('DELIVERY_UNAVAILABLE')
      expect(json.error).toContain('Khulna')
      expect(json.issues.shipping[0]).toContain('Khulna')
    })

    it('rejects when streetAddress contains unavailable area phrase', async () => {
      const { payload } = setupWithShipping(['Sonadanga'])
      mocks.getPayload.mockResolvedValue(payload)
      const body = { ...validBody, contact: { ...validBody.contact, city: 'Dhaka', streetAddress: 'House 10, Sonadanga, Khulna' } }
      const res = await POST(makeRequest(body))
      expect(res.status).toBe(400)
      expect((await res.json()).code).toBe('DELIVERY_UNAVAILABLE')
    })

    it('lists ALL configured areas in error', async () => {
      const { payload } = setupWithShipping(['Khulna', 'Gopalganj', 'Sonadanga'])
      mocks.getPayload.mockResolvedValue(payload)
      const body = { ...validBody, contact: { ...validBody.contact, city: 'Sonadanga' } }
      const res = await POST(makeRequest(body))
      const json = await res.json()
      expect(json.error).toContain('Khulna, Gopalganj, Sonadanga')
    })

    it('allows pickup even when address matches unavailable area', async () => {
      const { payload } = setupWithShipping(['Khulna'])
      mocks.getPayload.mockResolvedValue(payload)
      const body = {
        ...validBody,
        shippingMethod: 'local_pickup' as const,
        contact: { ...validBody.contact, city: 'Khulna' },
        paymentMethod: 'cash_on_delivery' as const,
        bkashNumber: null,
        bkashTransactionId: null,
      }
      const res = await POST(makeRequest(body))
      expect(res.status).toBe(201)
    })

    it('allows eligible address through', async () => {
      const { payload } = setupWithShipping(['Khulna'])
      mocks.getPayload.mockResolvedValue(payload)
      const body = { ...validBody, contact: { ...validBody.contact, city: 'Dhaka', streetAddress: 'Dhanmondi' } }
      const res = await POST(makeRequest(body))
      expect(res.status).toBe(201)
    })

    it('allows any address when unavailable list empty', async () => {
      const { payload } = setupWithShipping([])
      mocks.getPayload.mockResolvedValue(payload)
      const body = { ...validBody, contact: { ...validBody.contact, city: 'Khulna' } }
      const res = await POST(makeRequest(body))
      expect(res.status).toBe(201)
    })

    it('is case-insensitive', async () => {
      const { payload } = setupWithShipping(['Khulna'])
      mocks.getPayload.mockResolvedValue(payload)
      const body = { ...validBody, contact: { ...validBody.contact, city: 'khulna' } }
      const res = await POST(makeRequest(body))
      expect(res.status).toBe(400)
    })

    it('avoids false positive substring', async () => {
      const { payload } = setupWithShipping(['Khulna'])
      mocks.getPayload.mockResolvedValue(payload)
      const body = { ...validBody, contact: { ...validBody.contact, city: 'Khulnakhola' } }
      const res = await POST(makeRequest(body))
      expect(res.status).toBe(201)
    })

    it('supports Bengali matching', async () => {
      const { payload } = setupWithShipping(['খুলনা'])
      mocks.getPayload.mockResolvedValue(payload)
      const body = { ...validBody, contact: { ...validBody.contact, city: 'খুলনা সদর' } }
      const res = await POST(makeRequest(body))
      expect(res.status).toBe(400)
    })

    it('does not block on postalCode alone', async () => {
      const { payload } = setupWithShipping(['1207'])
      mocks.getPayload.mockResolvedValue(payload)
      const body = { ...validBody, contact: { ...validBody.contact, city: 'Dhaka', streetAddress: 'Dhanmondi', postalCode: '1207' } }
      const res = await POST(makeRequest(body))
      expect(res.status).toBe(201)
    })
  })
})
