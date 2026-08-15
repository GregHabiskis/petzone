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

import { getStorefrontArchiveProducts, getStorefrontCartRecommendationCandidates, getStorefrontCatalogPage, getStorefrontProductBySlug, getStorefrontProductDocuments, getStorefrontProducts, getStorefrontRelatedProducts, getStorefrontBrands, searchStorefrontProducts } from './storefront-products'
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
    expect(query.populate).toBeUndefined()
    expect(query.select.images).toBe(true)
  })

  it('fetches only the requested server-filtered card page', async () => {
    mocks.find.mockResolvedValueOnce({
      docs: [{ id: 7, name: 'Cat food', slug: 'cat-food', brand: { id: 3, name: 'Reflex Plus' }, categories: [], petTypes: ['Cat'], price: 500 }],
      totalDocs: 1,
      hasNextPage: false,
    }).mockResolvedValueOnce({
      docs: [{ id: 7, name: 'Cat food', slug: 'cat-food', sku: 'CAT-1', price: 500, weightGrams: 100, stock: 3, brand: { id: 3, name: 'Reflex Plus' }, categories: [], petTypes: ['Cat'], images: [], variants: [] }],
      totalDocs: 1,
      hasNextPage: false,
    })

    const result = await getStorefrontCatalogPage({ brand: 'Reflex Plus', page: '1', limit: '10' })
    const productQueries = mocks.find.mock.calls.map(([query]) => query).filter((query) => query.collection === 'products')
    expect(result.products).toHaveLength(1)
    expect(productQueries).toHaveLength(2)
    expect(productQueries[0]).toMatchObject({ depth: 1, limit: 1000, pagination: false, where: { status: { equals: 'active' } } })
    expect(productQueries[0].populate).toBeUndefined()
    expect(productQueries[0].select).not.toHaveProperty('images')
    expect(productQueries[0].select).not.toHaveProperty('variants')
    expect(productQueries[1]).toMatchObject({ depth: 1, limit: 1, pagination: false, where: { and: [{ status: { equals: 'active' } }, { id: { in: ['7'] } }] } })
    expect(productQueries[1].select).not.toHaveProperty('description')
  })

  it('bounds predictive search to five active matching products', async () => {
    mocks.find.mockResolvedValue({ docs: [], totalDocs: 0, hasNextPage: false })
    await searchStorefrontProducts('cat')
    const query = findCall('products')
    expect(query).toMatchObject({ depth: 1, limit: 5, page: 1, where: { and: [{ status: { equals: 'active' } }, { or: expect.any(Array) }] } })
    expect(query.select).toEqual(expect.objectContaining({ name: true, slug: true, images: true }))
    expect(query.select).not.toHaveProperty('variants')
  })

  it('resolves taxonomy names and only uses exact canonical pet values', async () => {
    mocks.find.mockImplementation(async (query: { collection: string }) => {
      if (query.collection === 'brands') return { docs: [{ id: 8, name: 'Smart Cat', slug: 'smart-cat' }], totalDocs: 1 }
      if (query.collection === 'categories') return { docs: [{ id: 9, name: 'Medicine', slug: 'medicine' }], totalDocs: 1 }
      return { docs: [], totalDocs: 0, hasNextPage: false }
    })

    await searchStorefrontProducts(' cat ')
    const productQuery = findCall('products')
    const productMatches = productQuery.where.and[1].or

    expect(productMatches).toEqual(expect.arrayContaining([
      { name: { contains: 'cat' } },
      { slug: { contains: 'cat' } },
      { sku: { contains: 'cat' } },
      { brand: { in: [8] } },
      { categories: { in: [9] } },
      { petTypes: { in: ['Cat'] } },
    ]))
    expect(productMatches.some((match: Record<string, unknown>) => 'petTypes' in match && JSON.stringify(match).includes('contains'))).toBe(false)

    mocks.find.mockClear()
    await searchStorefrontProducts('smart')
    const arbitraryQuery = findCall('products')
    expect(arbitraryQuery.where.and[1].or.some((match: Record<string, unknown>) => 'petTypes' in match)).toBe(false)
  })

  it('escapes wildcard characters once in scalar search fields and keeps inactive products out of the query', async () => {
    mocks.find.mockResolvedValue({ docs: [], totalDocs: 0, hasNextPage: false })

    await searchStorefrontProducts('  100%_match  ')
    const query = findCall('products')
    const matches = query.where.and[1].or

    expect(matches).toEqual(expect.arrayContaining([
      { name: { contains: '100\\%\\_match' } },
      { slug: { contains: '100\\%\\_match' } },
      { sku: { contains: '100\\%\\_match' } },
    ]))
    expect(query.where.and[0]).toEqual({ status: { equals: 'active' } })
    expect(matches.some((match: Record<string, unknown>) => 'petTypes' in match)).toBe(false)
  })

  it('fetches manual archive cards by ID instead of the full catalog', async () => {
    mocks.find.mockResolvedValue({
      docs: [{ id: 9, name: 'Archive food', slug: 'archive-food', sku: 'ARCHIVE-1', price: 500, weightGrams: 100, stock: 3, brand: { id: 3, name: 'Brand' }, categories: [], petTypes: ['Cat'], images: [], variants: [] }],
      totalDocs: 1,
      hasNextPage: false,
    })
    await getStorefrontArchiveProducts([{ source: 'manual', productIDs: ['9'], limit: 1 }])
    expect(findCall('products')).toMatchObject({ depth: 1, limit: 1, pagination: false, where: { and: [{ status: { equals: 'active' } }, { id: { in: ['9'] } }] } })
  })

  it('uses a bounded direct featured query instead of scanning catalog facets', async () => {
    mocks.find.mockResolvedValueOnce({
      docs: [{ id: 12, name: 'Featured food', price: 500, featured: true, featuredOrder: 1 }],
      totalDocs: 1,
      hasNextPage: false,
    }).mockResolvedValueOnce({
      docs: [{ id: 12, name: 'Featured food', slug: 'featured-food', sku: 'FEATURED-1', price: 500, weightGrams: 100, stock: 3, brand: { id: 3, name: 'Brand' }, categories: [], petTypes: [], images: [], variants: [] }],
      totalDocs: 1,
      hasNextPage: false,
    })

    const products = await getStorefrontArchiveProducts([{ source: 'featured', limit: 4 }])
    const productQueries = mocks.find.mock.calls.map(([query]) => query).filter((query) => query.collection === 'products')
    expect(products).toHaveLength(1)
    expect(productQueries[0]).toMatchObject({ depth: 0, limit: 4, pagination: false, where: { and: [{ status: { equals: 'active' } }, { featured: { equals: true } }] } })
    expect(productQueries[0].select).not.toHaveProperty('images')
    expect(productQueries[0].select).not.toHaveProperty('variants')
    expect(productQueries[1]).toMatchObject({ depth: 1, limit: 1, pagination: false, where: { and: [{ status: { equals: 'active' } }, { id: { in: ['12'] } }] } })
  })

  it('uses bounded context and candidate reads for cart recommendations', async () => {
    mocks.find.mockResolvedValueOnce({
      docs: [{ id: 1, slug: 'cart-food', brand: 3, categories: [4], petTypes: ['Cat'] }],
      totalDocs: 1,
      hasNextPage: false,
    }).mockResolvedValueOnce({
      docs: [{ id: 2, name: 'Recommended food', slug: 'recommended-food', sku: 'REC-1', price: 500, weightGrams: 100, stock: 2, brand: { id: 3, name: 'Brand' }, categories: [], petTypes: ['Cat'], images: [], variants: [] }],
      totalDocs: 1,
      hasNextPage: false,
    })

    const products = await getStorefrontCartRecommendationCandidates(['1'])
    const queries = mocks.find.mock.calls.map(([query]) => query).filter((query) => query.collection === 'products')
    expect(products).toHaveLength(1)
    expect(queries).toHaveLength(2)
    expect(queries[0]).toMatchObject({ depth: 0, limit: 1, pagination: false, select: { slug: true, brand: true, categories: true, petTypes: true } })
    expect(queries[1]).toMatchObject({ depth: 1, limit: 24, pagination: false })
    expect(queries[1].select).not.toHaveProperty('description')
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
    expect(listing.select).not.toHaveProperty('featuredImage')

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

  it('allows homepage callers to cap post previews', async () => {
    await getStorefrontPosts(12)
    const listings = mocks.find.mock.calls.map(([query]) => query).filter((query) => query.collection === 'posts')
    const listing = listings[listings.length - 1]
    expect(listing).toMatchObject({ depth: 1, limit: 12, pagination: false })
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

  it('selects only safe public settings fields and defaults trackers to disabled', async () => {
    mocks.findGlobal.mockResolvedValueOnce({
      contact: {},
      uiCopy: {},
      analytics: {
        ga4MeasurementId: 'G-LEGACY123',
        metaPixelId: '123456789',
        enableGoogleAnalytics: undefined,
        enableMetaPixel: false,
      },
    })
    const settings = await getStorefrontSettings()
    const query = mocks.findGlobal.mock.calls[0][0]
    expect(query).toMatchObject({ slug: 'site-settings', depth: 1, overrideAccess: false })
    expect(query.select).toMatchObject({ announcement: true, footer: true, footerSettings: expect.any(Object), analytics: true })
    expect(query.select).not.toHaveProperty('navigation')
    expect(query.select.contact).not.toHaveProperty('address')
    expect(settings.analytics).not.toHaveProperty('ga4ID')
    expect(settings.analytics).not.toHaveProperty('metaPixelID')
  })
})
