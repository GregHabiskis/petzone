import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  get: vi.fn(async () => Response.json({ ok: true })),
  post: vi.fn(async () => Response.json({ ok: true })),
  del: vi.fn(async () => Response.json({ ok: true })),
  patch: vi.fn(async () => Response.json({ ok: true })),
  put: vi.fn(async () => Response.json({ ok: true })),
  options: vi.fn(async () => Response.json({ ok: true })),
}))

vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('@payloadcms/next/routes', () => ({
  REST_GET: () => mocks.get,
  REST_POST: () => mocks.post,
  REST_DELETE: () => mocks.del,
  REST_PATCH: () => mocks.patch,
  REST_PUT: () => mocks.put,
  REST_OPTIONS: () => mocks.options,
}))

import { GET, POST } from './route'

function args(slug?: string[]) {
  return { params: Promise.resolve({ slug }) }
}

describe('Payload REST customer boundary', () => {
  beforeEach(() => vi.clearAllMocks())

  it('rejects generic customer authentication and CRUD paths', async () => {
    const response = await POST(new Request('http://localhost/api/customers/login', { method: 'POST' }), args(['customers', 'login']))

    expect(response.status).toBe(404)
    expect(mocks.post).not.toHaveBeenCalled()
  })

  it('preserves unrelated Payload REST APIs', async () => {
    const response = await GET(new Request('http://localhost/api/products', { method: 'GET' }), args(['products']))

    expect(response.status).toBe(200)
    expect(mocks.get).toHaveBeenCalledOnce()
  })
})
