import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  revalidateTag: vi.fn(),
  unstableCache: vi.fn((reader: (...args: unknown[]) => unknown) => reader),
}))

vi.mock('next/cache', () => ({
  revalidateTag: mocks.revalidateTag,
  unstable_cache: mocks.unstableCache,
}))

import {
  brandPublicTags,
  categoryPublicTags,
  invalidatePublicTags,
  pagePublicTags,
  postPublicTags,
  productPublicTags,
  PUBLIC_CACHE_NAMESPACE,
  PUBLIC_CACHE_TTLS,
} from './public-cache'
import {
  invalidateBrandPublicCache,
  invalidateCategoryPublicCache,
  invalidateMediaPublicCache,
  invalidateMediaPublicCacheAfterDelete,
  invalidatePagePublicCache,
  invalidatePostPublicCache,
  invalidateProductPublicCache,
} from './public-cache-hooks'
afterEach(() => {
  mocks.revalidateTag.mockReset()
  vi.restoreAllMocks()
})

describe('public cache tags', () => {
  it('uses a versioned namespace with conservative public TTL classes', () => {
    expect(PUBLIC_CACHE_NAMESPACE).toBe('petzone-public-v2')
    expect(PUBLIC_CACHE_TTLS).toEqual({ catalog: 300, productDetails: 300, taxonomy: 900, content: 900, siteSettings: 600, shipping: 600, sitemap: 1800 })
  })

  it('includes collection and individual product tags', () => {
    expect(productPublicTags('new-slug')).toEqual(expect.arrayContaining(['public:catalog', 'public:product-details', 'public:product:new-slug', 'public:sitemap']))
  })

  it('includes collection and individual content/taxonomy tags', () => {
    expect(brandPublicTags('brand')).toContain('public:brand:brand')
    expect(categoryPublicTags('category')).toContain('public:category:category')
    expect(pagePublicTags('home')).toContain('public:page:home')
    expect(postPublicTags('post')).toContain('public:post:post')
  })

  it('deduplicates tags and uses a conservative revalidation profile', () => {
    invalidatePublicTags(['public:catalog', 'public:catalog'])
    expect(mocks.revalidateTag).toHaveBeenCalledTimes(1)
    expect(mocks.revalidateTag).toHaveBeenCalledWith('public:catalog', 'max')
  })
})

describe('public cache invalidation hooks', () => {
  it('invalidates both old and new product slugs', () => {
    invalidateProductPublicCache({ doc: { id: 2, slug: 'new-product' }, previousDoc: { id: 2, slug: 'old-product' } } as never)
    const tags = mocks.revalidateTag.mock.calls.map(([tag]) => tag)
    expect(tags).toContain('public:product:new-product')
    expect(tags).toContain('public:product:old-product')
    expect(tags).toContain('public:product-details')
    expect(mocks.revalidateTag.mock.calls.every(([, profile]) => profile && typeof profile === 'object' && profile.expire === 0)).toBe(true)
  })

  it('invalidates old and new page, post, brand, and category slugs', () => {
    invalidatePagePublicCache({ doc: { id: 1, slug: 'new-page' }, previousDoc: { id: 1, slug: 'old-page' } } as never)
    invalidatePostPublicCache({ doc: { id: 1, slug: 'new-post' }, previousDoc: { id: 1, slug: 'old-post' } } as never)
    invalidateBrandPublicCache({ doc: { id: 1, slug: 'new-brand' }, previousDoc: { id: 1, slug: 'old-brand' } } as never)
    invalidateCategoryPublicCache({ doc: { id: 1, slug: 'new-category' }, previousDoc: { id: 1, slug: 'old-category' } } as never)
    const tags = mocks.revalidateTag.mock.calls.map(([tag]) => tag)
    expect(tags).toEqual(expect.arrayContaining([
      'public:page:new-page', 'public:page:old-page',
      'public:post:new-post', 'public:post:old-post',
      'public:brand:new-brand', 'public:brand:old-brand',
      'public:category:new-category', 'public:category:old-category',
    ]))
  })

  it('does not fail a successful mutation when tag invalidation throws', () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    mocks.revalidateTag.mockImplementationOnce(() => { throw new Error('test failure') })
    expect(() => invalidateProductPublicCache({ doc: { id: 2, slug: 'product' }, previousDoc: undefined } as never)).not.toThrow()
    expect(errorLog).toHaveBeenCalledWith(expect.stringContaining('public-cache-invalidation-failed'))
  })

  it('invalidates all public readers when media changes directly', () => {
    invalidateMediaPublicCache({ doc: { id: 1 } } as never)
    invalidateMediaPublicCacheAfterDelete({ doc: { id: 1 } } as never)
    const tags = mocks.revalidateTag.mock.calls.map(([tag]) => tag)
    expect(tags).toEqual(expect.arrayContaining([
      'public:catalog',
      'public:product-details',
      'public:pages',
      'public:posts',
      'public:site-settings',
      'public:sitemap',
    ]))
  })
})
