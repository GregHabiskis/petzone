import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const cache = (fn: (...args: unknown[]) => unknown) => {
    let key = ''
    let value: unknown
    let hasValue = false
    return (...args: unknown[]) => {
      const nextKey = JSON.stringify(args)
      if (!hasValue || nextKey !== key) {
        key = nextKey
        value = fn(...args)
        hasValue = true
      }
      return value
    }
  }
  return {
    cache,
    find: vi.fn(),
    findGlobal: vi.fn(),
    getPayload: vi.fn(),
  }
})

vi.mock('react', () => ({ cache: mocks.cache }))
vi.mock('payload', () => ({ getPayload: mocks.getPayload }))
vi.mock('@payload-config', () => ({ default: {} }))

import { getStorefrontProductBySlug, getStorefrontProductDocuments, getStorefrontProducts, getStorefrontRelatedProducts, getStorefrontBrands, getStorefrontSearchProducts } from './storefront-products'
import { getStorefrontPage, getStorefrontPost, getStorefrontPosts } from './storefront-content'
import { getStorefrontSettings } from './storefront-settings'

function findCall(collection: string) {
  return mocks.find.mock.calls.map(([query]) => query).find((query) => query.collection === collection)
}

beforeEach(() => {
  mocks.find.mockReset()
  mocks.findGlobal.mockReset()
  mocks.getPayload.mockReset()
  mocks.find.mockResolvedValue({ docs: [], totalDocs: 0, hasNextPage: false })
  mocks.findGlobal.mockResolvedValue({ contact: {}, uiCopy: {}, analytics: {} })
  mocks.getPayload.mockResolvedValue({ find: mocks.find, findGlobal: mocks.findGlobal })
})

describe('public Payload reader query shapes', () => {
  it('keeps catalog cards free of rich text and wide relationship documents', async () => {
    await getStorefrontProducts()
    const query = findCall('products')

    expect(query).toMatchObject({
      where: { status: { equals: 'active' } },
      depth: 1,
      limit: 1000,
      pagination: false,
      overrideAccess: false,
    })
    expect(query.select).not.toHaveProperty('description')
    expect(query.select).not.toHaveProperty('details')
    expect(query.select).not.toHaveProperty('seo')
    expect(query.select.variants).toEqual({
      id: true,
      name: true,
      sku: true,
      price: true,
      compareAtPrice: true,
      weightGrams: true,
      stock: true,
    })
    expect(query.populate).toEqual(expect.objectContaining({
      brands: { name: true },
      categories: { name: true },
      media: expect.objectContaining({ url: true, sizes: { card: { url: true } } }),
    }))
  })

  it('uses a smaller catalog projection for the global predictive search', async () => {
    await getStorefrontSearchProducts()
    const query = findCall('products')
    expect(query).toMatchObject({ depth: 1, limit: 1000, pagination: false, where: { status: { equals: 'active' } } })
    expect(query.select).toEqual({ name: true, slug: true, brand: true, categories: true, petTypes: true, price: true, images: true })
    expect(query.select).not.toHaveProperty('variants')
    expect(query.select).not.toHaveProperty('description')
  })

  it('uses one bounded direct query for product details and shares it across summary/document readers', async () => {
    mocks.find.mockResolvedValue({
      docs: [{ id: 1, name: 'Food', slug: 'food', sku: 'FOOD-1', price: 10, weightGrams: 100, stock: 2, brand: { id: 1, name: 'Brand' }, categories: [], images: [], petTypes: [], variants: [] }],
      totalDocs: 1,
      hasNextPage: false,
    })

    await getStorefrontProductBySlug('food')
    await getStorefrontProductDocuments('food')
    const productQueries = mocks.find.mock.calls.map(([query]) => query).filter((query) => query.collection === 'products')

    expect(productQueries).toHaveLength(1)
    expect(productQueries[0]).toMatchObject({
      where: { and: [{ slug: { equals: 'food' } }, { status: { equals: 'active' } }] },
      depth: 1,
      limit: 1,
      pagination: false,
      overrideAccess: false,
    })
    expect(productQueries[0].select).toMatchObject({ description: true, details: true, seo: true })
  })

  it('uses a bounded public recommendation query instead of the full catalog', async () => {
    await getStorefrontRelatedProducts('food', 1, 'Brand', ['Cat'], [], 4)
    const query = findCall('products')

    expect(query).toMatchObject({ depth: 1, limit: 16, pagination: false, overrideAccess: false })
    expect(query.where).toEqual({
      and: [
        { status: { equals: 'active' } },
        { slug: { not_equals: 'food' } },
        { or: [{ brand: { equals: 1 } }, { petTypes: { in: ['Cat'] } }] },
      ],
    })
  })

  it('projects the public brand directory to names', async () => {
    await getStorefrontBrands()
    expect(findCall('brands')).toMatchObject({ depth: 0, limit: 1000, pagination: false, select: { name: true } })
  })

  it('uses body-free post listings and a direct full-body post query', async () => {
    await getStorefrontPosts()
    const listing = findCall('posts')
    expect(listing).toMatchObject({
      where: { _status: { equals: 'published' } },
      depth: 1,
      limit: 100,
      pagination: false,
      select: expect.objectContaining({ title: true, excerpt: true }),
    })
    expect(listing.select).not.toHaveProperty('content')

    mocks.find.mockReset()
    mocks.find.mockResolvedValue({ docs: [], totalDocs: 0, hasNextPage: false })
    await getStorefrontPost('care-guide')
    const detail = findCall('posts')
    expect(detail).toMatchObject({
      where: { and: [{ slug: { equals: 'care-guide' } }, { _status: { equals: 'published' } }] },
      depth: 1,
      limit: 1,
      pagination: false,
      select: expect.objectContaining({ content: true }),
    })
  })

  it('keeps page fields explicit and deduplicates repeated page reads', async () => {
    await Promise.all([getStorefrontPage('home'), getStorefrontPage('home')])
    const pages = mocks.find.mock.calls.map(([query]) => query).filter((query) => query.collection === 'pages')
    expect(pages).toHaveLength(1)
    expect(pages[0]).toMatchObject({
      where: { and: [{ slug: { equals: 'home' } }, { _status: { equals: 'published' } }] },
      depth: 1,
      limit: 1,
      pagination: false,
      select: expect.objectContaining({ content: true, layout: true, seo: true }),
    })
  })

  it('selects only safe public settings fields', async () => {
    await getStorefrontSettings()
    const query = mocks.findGlobal.mock.calls[0][0]
    expect(query).toMatchObject({ slug: 'site-settings', depth: 1, overrideAccess: false })
    expect(query.select).toMatchObject({ announcement: true, footer: true, footerSettings: expect.any(Object), analytics: true })
    expect(query.select).not.toHaveProperty('navigation')
    expect(query.select.contact).not.toHaveProperty('address')
  })
})
