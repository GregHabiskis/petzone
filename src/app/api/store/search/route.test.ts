import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ search: vi.fn() }))

vi.mock('@/lib/storefront-products', () => ({ searchStorefrontProducts: mocks.search }))

import { GET } from './route'

describe('public predictive search route', () => {
  beforeEach(() => {
    mocks.search.mockReset()
    mocks.search.mockResolvedValue([{ id: '1', slug: 'cat-food', name: 'Cat food', brand: 'Brand', category: 'Cat', price: 500, image: '/cat.jpg' }])
  })

  it('does not query Payload for short terms and prevents browser caching', async () => {
    const response = await GET(new Request('http://localhost/api/store/search?q=c'))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ products: [] })
    expect(mocks.search).not.toHaveBeenCalled()
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('returns only bounded public search results', async () => {
    const response = await GET(new Request('http://localhost/api/store/search?q=cat'))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ products: expect.any(Array) })
    expect(mocks.search).toHaveBeenCalledWith('cat')
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('returns a distinct error response when the search backend fails', async () => {
    mocks.search.mockRejectedValueOnce(new Error('database query failed'))

    const response = await GET(new Request('http://localhost/api/store/search?q=cat'))

    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({ error: 'Search is temporarily unavailable. Please try again.', requestId: expect.any(String) })
    expect(response.headers.get('x-request-id')).toEqual(expect.any(String))
  })
})
