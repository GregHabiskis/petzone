import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ recommendations: vi.fn() }))

vi.mock('@/lib/storefront-products', () => ({ getStorefrontCartRecommendationCandidates: mocks.recommendations }))

import { GET } from './route'

describe('public cart recommendations route', () => {
  beforeEach(() => {
    mocks.recommendations.mockReset()
    mocks.recommendations.mockResolvedValue([])
  })

  it('passes only bounded product identifiers to the public reader', async () => {
    const response = await GET(new Request('http://localhost/api/store/recommendations?id=1&id=2'))

    expect(response.status).toBe(200)
    expect(mocks.recommendations).toHaveBeenCalledWith(['1', '2'])
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
})
