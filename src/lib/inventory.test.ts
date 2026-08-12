// @vitest-environment node

import { describe, expect, it, vi, beforeEach } from 'vitest'
import { restoreStockOnCancel } from './inventory'

const acquireAdvisoryLocks = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock('./advisory-locks', () => ({ acquireAdvisoryLocks }))

function makeReq(client: { query: ReturnType<typeof vi.fn>; release: ReturnType<typeof vi.fn> }) {
  const findByID = vi.fn()
  const update = vi.fn()

  return {
    payload: {
      db: { pool: { connect: vi.fn(async () => client) } },
      findByID,
      update,
    },
    context: { orderCommand: true },
  } as unknown as Parameters<typeof restoreStockOnCancel>[0]['req']
}

function makeItem(overrides: Record<string, unknown> = {}) {
  return { product: 10, quantity: 2, unitPrice: 500, unitWeightGrams: 1000, productName: 'Cat Food', ...overrides }
}

const ctx = { collection: {} as never, context: { orderCommand: true } as never }

describe('restoreStockOnCancel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('skips non-cancel status changes', async () => {
    const client = { query: vi.fn(), release: vi.fn() }
    const req = makeReq(client)
    const result = await restoreStockOnCancel({ ...ctx, data: { id: 1, status: 'shipped' }, originalDoc: { id: 1, status: 'confirmed' }, req, operation: 'update' })
    expect(result).toEqual(expect.objectContaining({ id: 1, status: 'shipped' }))
    expect(client.query).not.toHaveBeenCalled()
  })

  it('skips if already cancelled', async () => {
    const client = { query: vi.fn(), release: vi.fn() }
    const req = makeReq(client)
    const result = await restoreStockOnCancel({ ...ctx, data: { id: 1, status: 'cancelled' }, originalDoc: { id: 1, status: 'cancelled' }, req, operation: 'update' })
    expect(result).toEqual(expect.objectContaining({ id: 1, status: 'cancelled' }))
    expect(client.query).not.toHaveBeenCalled()
  })

  it('skips if stockRestored is already true', async () => {
    const client = { query: vi.fn(), release: vi.fn() }
    const req = makeReq(client)
    const result = await restoreStockOnCancel({ ...ctx, data: { id: 1, status: 'cancelled', stockRestored: true }, originalDoc: { id: 1, status: 'confirmed' }, req, operation: 'update' })
    expect(result).toEqual(expect.objectContaining({ id: 1, status: 'cancelled', stockRestored: true }))
    expect(client.query).not.toHaveBeenCalled()
  })

  it('skips on create operation', async () => {
    const client = { query: vi.fn(), release: vi.fn() }
    const req = makeReq(client)
    await restoreStockOnCancel({ ...ctx, data: { id: 1 }, originalDoc: { id: 1 }, req, operation: 'create' })
    expect(client.query).not.toHaveBeenCalled()
  })

  it('restores stock for each product in the order', async () => {
    const client = { query: vi.fn(), release: vi.fn() }
    const req = makeReq(client)
    vi.mocked(req.payload.findByID).mockResolvedValue({ stock: 5 } as never)
    vi.mocked(req.payload.update).mockResolvedValue({ id: 10, stock: 7 } as never)

    const data = {
      id: 1,
      status: 'cancelled',
      items: [
        makeItem({ product: 10, quantity: 2 }),
        makeItem({ product: 20, quantity: 1 }),
      ],
    }

    const result = await restoreStockOnCancel({ ...ctx, data, originalDoc: { id: 1, status: 'received' }, req, operation: 'update' })

    expect(acquireAdvisoryLocks).toHaveBeenCalledWith(req.payload, req, ['product:10', 'product:20'])

    expect(req.payload.findByID).toHaveBeenCalledWith(expect.objectContaining({ id: 10, collection: 'products' }))
    expect(req.payload.findByID).toHaveBeenCalledWith(expect.objectContaining({ id: 20, collection: 'products' }))

    expect(req.payload.update).toHaveBeenCalledWith(expect.objectContaining({ id: 10, data: { stock: 7 } }))
    expect(req.payload.update).toHaveBeenCalledWith(expect.objectContaining({ id: 20, data: { stock: 6 } }))

    expect(result.stockRestored).toBe(true)
    expect(result.stockRestoredAt).toBeDefined()
  })

  it('handles relational product IDs (object format)', async () => {
    const client = { query: vi.fn(), release: vi.fn() }
    const req = makeReq(client)
    vi.mocked(req.payload.findByID).mockResolvedValue({ stock: 10 } as never)
    vi.mocked(req.payload.update).mockResolvedValue({ id: 15, stock: 12 } as never)

    const data = {
      id: 1,
      status: 'cancelled',
      items: [makeItem({ product: { id: 15 }, quantity: 2 })],
    }

    const result = await restoreStockOnCancel({ ...ctx, data, originalDoc: { id: 1, status: 'processing' }, req, operation: 'update' })
    expect(req.payload.findByID).toHaveBeenCalledWith(expect.objectContaining({ id: 15 }))
    expect(result.stockRestored).toBe(true)
  })

  it('handles items from originalDoc when data has none', async () => {
    const client = { query: vi.fn(), release: vi.fn() }
    const req = makeReq(client)
    vi.mocked(req.payload.findByID).mockResolvedValue({ stock: 3 } as never)
    vi.mocked(req.payload.update).mockResolvedValue({ id: 10, stock: 6 } as never)

    const data = { id: 1, status: 'cancelled' }
    const originalDoc = {
      id: 1,
      status: 'received',
      items: [{ product: 10, quantity: 3, productName: 'Dog Food', unitPrice: 400, unitWeightGrams: 500 }],
    }

    const result = await restoreStockOnCancel({ ...ctx, data, originalDoc, req, operation: 'update' })
    expect(req.payload.update).toHaveBeenCalledWith(expect.objectContaining({ id: 10, data: { stock: 6 } }))
    expect(result.stockRestored).toBe(true)
  })

  it('skips items with invalid product IDs', async () => {
    const client = { query: vi.fn(), release: vi.fn() }
    const req = makeReq(client)
    vi.mocked(req.payload.findByID).mockResolvedValue({ stock: 5 } as never)
    vi.mocked(req.payload.update).mockResolvedValue({ id: 10, stock: 7 } as never)

    const data = {
      id: 1,
      status: 'cancelled',
      items: [
        makeItem({ product: 10, quantity: 2 }),
        makeItem({ product: null, quantity: 1 }),
        makeItem({ product: undefined, quantity: 1 }),
      ],
    }

    await restoreStockOnCancel({ ...ctx, data, originalDoc: { id: 1, status: 'received' }, req, operation: 'update' })
    expect(req.payload.findByID).toHaveBeenCalledTimes(1)
    expect(req.payload.update).toHaveBeenCalledTimes(1)
  })

  it('restores stock atomically; failure rolls back the entire operation', async () => {
    const client = { query: vi.fn(), release: vi.fn() }
    const req = makeReq(client)
    vi.mocked(req.payload.findByID).mockResolvedValue({ stock: 5 } as never)
    vi.mocked(req.payload.update).mockRejectedValueOnce(new Error('DB error'))

    const data = {
      id: 1,
      status: 'cancelled',
      items: [makeItem({ product: 10, quantity: 2 })],
    }

    await expect(restoreStockOnCancel({ ...ctx, data, originalDoc: { id: 1, status: 'received' }, req, operation: 'update' }))
      .rejects.toThrow('DB error')

    expect(acquireAdvisoryLocks).toHaveBeenCalledWith(req.payload, req, ['product:10'])
  })

  it('deduplicates product IDs when same product appears in multiple items', async () => {
    const client = { query: vi.fn(), release: vi.fn() }
    const req = makeReq(client)
    vi.mocked(req.payload.findByID).mockResolvedValue({ stock: 5 } as never)
    vi.mocked(req.payload.update).mockResolvedValue({ id: 10, stock: 10 } as never)

    const data = {
      id: 1,
      status: 'cancelled',
      items: [
        makeItem({ product: 10, quantity: 2 }),
        makeItem({ product: 10, quantity: 3 }),
      ],
    }

    await restoreStockOnCancel({ ...ctx, data, originalDoc: { id: 1, status: 'received' }, req, operation: 'update' })

    expect(acquireAdvisoryLocks).toHaveBeenCalledWith(req.payload, req, ['product:10'])
    expect(req.payload.update).toHaveBeenCalledWith(expect.objectContaining({ id: 10, data: { stock: 10 } }))
  })

  it('does not restore stock twice on repeated cancellation updates', async () => {
    const client = { query: vi.fn(), release: vi.fn() }
    const req = makeReq(client)

    vi.mocked(req.payload.findByID).mockResolvedValue({ stock: 5 } as never)
    vi.mocked(req.payload.update).mockResolvedValue({ id: 10, stock: 7 } as never)

    const firstData = {
      id: 1,
      status: 'cancelled',
      stockRestored: false as boolean | null,
      items: [makeItem({ product: 10, quantity: 2 })],
    }
    const first = await restoreStockOnCancel({
      ...ctx,
      data: firstData,
      originalDoc: { id: 1, status: 'received' },
      req,
      operation: 'update',
    })
    expect(first.stockRestored).toBe(true)

    const secondData = {
      id: 1,
      status: 'cancelled',
      stockRestored: true,
      items: [makeItem({ product: 10, quantity: 2 })],
    }
    vi.clearAllMocks()

    const second = await restoreStockOnCancel({
      ...ctx,
      data: secondData,
      originalDoc: { id: 1, status: 'cancelled', stockRestored: true, items: [{ product: 10, quantity: 2, productName: 'Cat Food', unitPrice: 500, unitWeightGrams: 1000 }] },
      req,
      operation: 'update',
    })
    expect(second).toBe(secondData)
    expect(client.query).not.toHaveBeenCalled()
    expect(req.payload.update).not.toHaveBeenCalled()
  })

  it('restores variant stock instead of the parent stock', async () => {
    const client = { query: vi.fn(), release: vi.fn() }
    const req = makeReq(client)
    vi.mocked(req.payload.findByID).mockResolvedValue({
      stock: 99,
      variants: [{ id: 'variant-red', stock: 4, sku: 'CAT-RED' }],
    } as never)
    vi.mocked(req.payload.update).mockResolvedValue({ id: 10 } as never)

    const data = {
      id: 1,
      status: 'cancelled',
      items: [makeItem({ product: 10, variantId: 'variant-red', quantity: 2 })],
    }

    await restoreStockOnCancel({ ...ctx, data, originalDoc: { id: 1, status: 'processing' }, req, operation: 'update' })

    expect(req.payload.update).toHaveBeenCalledWith(expect.objectContaining({
      id: 10,
      data: { stock: 99, variants: [{ id: 'variant-red', stock: 6, sku: 'CAT-RED' }] },
    }))
  })

  it('rejects cancellation outside the controlled workflow', async () => {
    const req = makeReq({ query: vi.fn(), release: vi.fn() })
    req.context = {}
    const data = { id: 1, status: 'cancelled', items: [makeItem()] }

    await expect(restoreStockOnCancel({
      ...ctx,
      data,
      originalDoc: { id: 1, status: 'received' },
      req,
      operation: 'update',
    })).rejects.toThrow('controlled order workflow')
  })
})
