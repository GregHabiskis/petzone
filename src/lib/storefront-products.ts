import { cache } from 'react'
import type { Payload, Where } from 'payload'
import type { Brand, Media, Product as PayloadProduct } from '@/payload-types'
import { CATALOG_PETS, filterProducts, normalizeCatalogFilters, type CatalogFilterProduct, type Product, type ProductImage, type ProductOptionGroups } from './commerce'
import { auditPayloadResult } from './egress-audit'
import { FALLBACK_PRODUCT_IMAGE, normalizeMediaURL } from './media-url'
import { getPayloadClient } from './payload-client'
import { cachePublicReader, productPublicTags, PUBLIC_CACHE_TAGS, PUBLIC_CACHE_TTLS } from './public-cache'

/** Catalog cards/search never need Lexical bodies — keep server-rendered page payloads small. */
const CATALOG_SELECT = {
  name: true,
  slug: true,
  sku: true,
  brand: true,
  categories: true,
  petTypes: true,
  price: true,
  weightGrams: true,
  compareAtPrice: true,
  stock: true,
  images: true,
  featured: true,
  featuredOrder: true,
  productType: true,
  variants: {
    id: true,
    name: true,
    sku: true,
    price: true,
    compareAtPrice: true,
    weightGrams: true,
    stock: true,
  },
} as const

const PRODUCT_DETAIL_SELECT = {
  name: true,
  slug: true,
  productType: true,
  attributes: true,
  featured: true,
  featuredOrder: true,
  description: true,
  shortDescription: true,
  brand: true,
  categories: true,
  petTypes: true,
  images: true,
  price: true,
  weightGrams: true,
  compareAtPrice: true,
  sku: true,
  stock: true,
  status: true,
  variants: true,
  details: true,
  seo: true,
} as const

const CATALOG_FACET_SELECT = {
  name: true,
  slug: true,
  brand: true,
  categories: true,
  petTypes: true,
  price: true,
  compareAtPrice: true,
  featured: true,
  featuredOrder: true,
} as const

const SEARCH_SELECT = {
  name: true,
  slug: true,
  sku: true,
  brand: true,
  categories: true,
  petTypes: true,
  price: true,
  images: true,
} as const

const SEARCH_LIMIT = 5
const SEARCH_TAXONOMY_LIMIT = 25

export type StorefrontSearchProduct = {
  id: string
  slug: string
  name: string
  brand: string
  category: string
  petTypes?: string[]
  price: number
  image: string
}

export type StorefrontCatalogFacet = CatalogFilterProduct & {
  id: string
  slug: string
  compareAtPrice?: number
  featured?: boolean
  featuredOrder?: number
}

export type StorefrontCatalogQuery = {
  query?: string | null
  brand?: string | null
  pet?: string | null
  minPrice?: string | null
  maxPrice?: string | null
  page?: string | null
  limit?: string | null
}

export type StorefrontCatalogFilterState = ReturnType<typeof normalizeCatalogFilters>

export type StorefrontCatalogPage = {
  products: Product[]
  filters: StorefrontCatalogFilterState
  totalDocs: number
  currentPage: number
  totalPages: number
  pageSize: number
}

export type StorefrontProductArchiveRequest = {
  source: 'featured' | 'offers' | 'latest' | 'manual'
  productIDs?: string[]
  limit: number
}

type SearchTaxonomy = 'brands' | 'categories'

function relationshipName(value: number | Brand | null | undefined): string | undefined {
  return value && typeof value === 'object' ? value.name : undefined
}

function categoryName(document: Pick<PayloadProduct, 'categories' | 'petTypes'>): string {
  const petTypes = Array.isArray(document.petTypes)
    ? document.petTypes.filter((pet): pet is NonNullable<typeof pet> => Boolean(pet))
    : []
  const categories = Array.isArray(document.categories) ? document.categories : []
  return petTypes[0]
    ?? categories.map(relationshipName).find(Boolean)
    ?? 'Other'
}

function mediaURL(value: number | Media | null | undefined): string | undefined {
  if (!value || typeof value !== 'object') return undefined
  return normalizeMediaURL(value.sizes?.card?.url)
    ?? normalizeMediaURL(value.url)
    ?? normalizeMediaURL(value.thumbnailURL)
}

function mediaImage(value: number | Media | null | undefined): ProductImage | undefined {
  if (!value || typeof value !== 'object') return undefined
  const url = normalizeMediaURL(value.url) ?? normalizeMediaURL(value.sizes?.card?.url) ?? normalizeMediaURL(value.thumbnailURL)
  if (!url) return undefined
  const thumbnailURL = normalizeMediaURL(value.sizes?.thumbnail?.url) ?? normalizeMediaURL(value.thumbnailURL)
  return {
    id: String(value.id),
    url,
    ...(thumbnailURL ? { thumbnailURL } : {}),
    alt: value.alt || '',
    ...(value.width ? { width: value.width } : {}),
    ...(value.height ? { height: value.height } : {}),
  }
}

/** Payload's Postgres adapter adds the surrounding % for contains, but does not escape user wildcards. */
function escapeSearchPattern(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_')
}

function matchingPetType(value: string): string | undefined {
  const normalized = value.toLocaleLowerCase()
  return CATALOG_PETS.find((pet) => pet.toLocaleLowerCase() === normalized)
}

async function findMatchingTaxonomyIDs(payload: Pick<Payload, 'find'>, collection: SearchTaxonomy, pattern: string): Promise<number[]> {
  const result = await auditPayloadResult({
    operation: `storefront-product-search-${collection}`,
    collection,
    caller: 'searchStorefrontProducts',
    route: '/api/store/search',
    depth: 0,
    limit: SEARCH_TAXONOMY_LIMIT,
  }, () => payload.find({
    collection,
    where: { or: [{ name: { contains: pattern } }, { slug: { contains: pattern } }] },
    depth: 0,
    limit: SEARCH_TAXONOMY_LIMIT,
    pagination: false,
    overrideAccess: false,
    sort: 'name',
    select: { name: true, slug: true },
  }))

  return result.docs
    .map((document) => document.id)
    .filter((id): id is number => typeof id === 'number')
}

function mapStorefrontCatalogFacet(document: PayloadProduct): StorefrontCatalogFacet {
  const petTypes = Array.isArray(document.petTypes)
    ? document.petTypes.filter((pet): pet is NonNullable<typeof pet> => Boolean(pet))
    : []
  return {
    id: String(document.id),
    name: document.name,
    slug: document.slug,
    brand: relationshipName(document.brand) ?? 'Unknown brand',
    category: categoryName(document),
    ...(petTypes.length ? { petTypes: [...petTypes] } : {}),
    price: document.price,
    ...(typeof document.compareAtPrice === 'number' ? { compareAtPrice: document.compareAtPrice } : {}),
    ...(document.featured ? { featured: true } : {}),
    ...(typeof document.featuredOrder === 'number' ? { featuredOrder: document.featuredOrder } : {}),
  }
}

function mapStorefrontSearchProduct(document: PayloadProduct): StorefrontSearchProduct {
  const petTypes = Array.isArray(document.petTypes)
    ? document.petTypes.filter((pet): pet is NonNullable<typeof pet> => Boolean(pet))
    : []
  const image = (Array.isArray(document.images) ? document.images : [])
    .map((entry) => mediaURL(entry))
    .find(Boolean)
    ?? FALLBACK_PRODUCT_IMAGE
  return {
    id: String(document.id),
    slug: document.slug,
    name: document.name,
    brand: relationshipName(document.brand) ?? 'Unknown brand',
    category: categoryName(document),
    ...(petTypes.length ? { petTypes: [...petTypes] } : {}),
    price: document.price,
    image,
  }
}

function optionMap(value: unknown): Record<string, string> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const entries = Object.entries(value).filter((entry): entry is [string, string] => typeof entry[0] === 'string' && typeof entry[1] === 'string' && entry[1].length > 0)
  return entries.length ? Object.fromEntries(entries) : undefined
}

function optionGroups(value: unknown): ProductOptionGroups | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const groups: ProductOptionGroups = {}
  for (const [name, values] of Object.entries(value)) {
    if (!Array.isArray(values)) continue
    const normalized = values.filter((item): item is string => typeof item === 'string' && item.length > 0)
    if (normalized.length) groups[name] = [...new Set(normalized)]
  }
  return Object.keys(groups).length ? groups : undefined
}

export function mapStorefrontProduct(document: PayloadProduct): Product {
  const variants = (Array.isArray(document.variants) ? document.variants : []).flatMap((variant) => {
    if (!variant || typeof variant !== 'object') return []
    if (!variant.id || !variant.name || !variant.sku || variant.price == null || variant.weightGrams == null || variant.stock == null) return []
    const image = mediaImage(variant.image)
    const options = optionMap(variant.options)
    return [{ id: variant.id, name: variant.name, sku: variant.sku, price: variant.price, weightGrams: variant.weightGrams, stock: variant.stock, inStock: variant.stock > 0, ...(typeof variant.compareAtPrice === 'number' ? { compareAtPrice: variant.compareAtPrice } : {}), ...(options ? { options } : {}), ...(image ? { image } : {}) }]
  })
  const seoImage = mediaURL(document.seo?.image)
  const petTypes = Array.isArray(document.petTypes)
    ? document.petTypes.filter((pet): pet is NonNullable<typeof pet> => Boolean(pet))
    : []
  const categories = Array.isArray(document.categories) ? document.categories : []
  const category = petTypes[0]
    ?? categories.map(relationshipName).find(Boolean)
    ?? 'Other'
  const images = Array.isArray(document.images) ? document.images : []
  const image = images.map((entry) => mediaURL(entry)).find(Boolean) ?? FALLBACK_PRODUCT_IMAGE
  const attributes = optionGroups(document.attributes)

  return {
    id: String(document.id),
    slug: document.slug,
    sku: document.sku,
    name: document.name,
    ...(document.shortDescription ? { shortDescription: document.shortDescription } : {}),
    brand: relationshipName(document.brand) ?? 'Unknown brand',
    category,
    ...(petTypes.length ? { petTypes: [...petTypes] } : {}),
    price: variants.length ? Math.min(...variants.map((variant) => variant.price)) : document.price,
    weightGrams: document.weightGrams,
    ...(typeof document.compareAtPrice === 'number' ? { compareAtPrice: document.compareAtPrice } : {}),
    image,
    inStock: variants.length ? variants.some((variant) => variant.inStock) : document.stock > 0,
    ...(document.featured ? { featured: true } : {}),
    ...(typeof document.featuredOrder === 'number' ? { featuredOrder: document.featuredOrder } : {}),
    ...(variants.length ? { variants } : {}),
    ...(attributes ? { attributes } : {}),
    ...(document.compareAtPrice && document.compareAtPrice > document.price ? { badge: 'Sale' } : {}),
    ...(document.seo?.title || document.seo?.description || seoImage || document.seo?.canonical
      ? {
          seo: {
            ...(document.seo?.title ? { title: document.seo.title } : {}),
            ...(document.seo?.description ? { description: document.seo.description } : {}),
            ...(seoImage ? { image: seoImage } : {}),
            ...(document.seo?.canonical ? { canonical: document.seo.canonical } : {}),
          },
        }
      : {}),
  }
}

async function readStorefrontProducts(): Promise<Product[]> {
  const payload = await getPayloadClient('getStorefrontProducts')
  const result = await auditPayloadResult({
    operation: 'storefront-products',
    collection: 'products',
    caller: 'getStorefrontProducts',
    depth: 1,
    limit: 1000,
  }, () => payload.find({
    collection: 'products',
    where: { status: { equals: 'active' } },
    depth: 1,
    limit: 1000,
    pagination: false,
    overrideAccess: false,
    sort: 'name',
    select: CATALOG_SELECT,
  }))
  return result.docs.map((document) => mapStorefrontProduct(document as PayloadProduct))
}

const cachedStorefrontProducts = cachePublicReader('catalog-products', readStorefrontProducts, {
  tags: [PUBLIC_CACHE_TAGS.catalog, PUBLIC_CACHE_TAGS.brands, PUBLIC_CACHE_TAGS.categories, PUBLIC_CACHE_TAGS.sitemap],
  revalidate: PUBLIC_CACHE_TTLS.catalog,
})

export const getStorefrontProducts = cache(async (): Promise<Product[]> => cachedStorefrontProducts())

async function readStorefrontCatalogFacets(): Promise<StorefrontCatalogFacet[]> {
  const payload = await getPayloadClient('getStorefrontCatalogFacets')
  const result = await auditPayloadResult({
    operation: 'storefront-catalog-facets',
    collection: 'products',
    caller: 'getStorefrontCatalogPage',
    depth: 1,
    limit: 1000,
  }, () => payload.find({
    collection: 'products',
    where: { status: { equals: 'active' } },
    depth: 1,
    limit: 1000,
    pagination: false,
    overrideAccess: false,
    sort: 'name',
    select: CATALOG_FACET_SELECT,
  }))
  return result.docs.map((document) => mapStorefrontCatalogFacet(document as PayloadProduct))
}

const cachedStorefrontCatalogFacets = cachePublicReader('catalog-facets', readStorefrontCatalogFacets, {
  tags: [PUBLIC_CACHE_TAGS.catalog, PUBLIC_CACHE_TAGS.brands, PUBLIC_CACHE_TAGS.categories],
  revalidate: PUBLIC_CACHE_TTLS.catalog,
})

export const getStorefrontCatalogFacets = cache(async (): Promise<StorefrontCatalogFacet[]> => cachedStorefrontCatalogFacets())

const CATALOG_PAGE_SIZES = [10, 20, 40, 60] as const
const DEFAULT_CATALOG_PAGE_SIZE = 20

function pageSize(value: string | null | undefined): number {
  const parsed = Number(value)
  return (CATALOG_PAGE_SIZES as readonly number[]).includes(parsed) ? parsed : DEFAULT_CATALOG_PAGE_SIZE
}

function positivePage(value: string | null | undefined): number {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1
}

async function readStorefrontCardProducts(ids: string[], caller: string): Promise<Product[]> {
  if (!ids.length) return []
  const payload = await getPayloadClient(caller)
  const result = await auditPayloadResult({
    operation: 'storefront-card-products',
    collection: 'products',
    caller,
    depth: 1,
    limit: ids.length,
  }, () => payload.find({
    collection: 'products',
    where: { and: [{ status: { equals: 'active' } }, { id: { in: ids } }] },
    depth: 1,
    limit: ids.length,
    pagination: false,
    overrideAccess: false,
    sort: 'name',
    select: CATALOG_SELECT,
  }))
  const productsByID = new Map(result.docs.map((document) => {
    const product = mapStorefrontProduct(document as PayloadProduct)
    return [product.id, product] as const
  }))
  return ids.flatMap((id) => {
    const product = productsByID.get(id)
    return product ? [product] : []
  })
}

async function readStorefrontCatalogPage(query: StorefrontCatalogQuery): Promise<StorefrontCatalogPage> {
  const facets = await getStorefrontCatalogFacets()
  const filters = normalizeCatalogFilters(facets, query)
  const visible = filterProducts(facets, filters)
  const size = pageSize(query.limit)
  const totalPages = Math.max(1, Math.ceil(visible.length / size))
  const currentPage = Math.min(positivePage(query.page), totalPages)
  const ids = visible.slice((currentPage - 1) * size, currentPage * size).map((product) => product.id)
  const products = await readStorefrontCardProducts(ids, 'getStorefrontCatalogPage')
  return { products, filters, totalDocs: visible.length, currentPage, totalPages, pageSize: size }
}

const cachedStorefrontCatalogPage = cachePublicReader('catalog-page', readStorefrontCatalogPage, {
  tags: [PUBLIC_CACHE_TAGS.catalog, PUBLIC_CACHE_TAGS.brands, PUBLIC_CACHE_TAGS.categories],
  revalidate: PUBLIC_CACHE_TTLS.catalog,
})

export const getStorefrontCatalogPage = cache(async (query: StorefrontCatalogQuery): Promise<StorefrontCatalogPage> => cachedStorefrontCatalogPage(query))

export async function searchStorefrontProducts(query: string): Promise<StorefrontSearchProduct[]> {
  const normalized = query.trim().slice(0, 100)
  if (normalized.length < 2) return []

  const payload = await getPayloadClient('searchStorefrontProducts')
  const pattern = escapeSearchPattern(normalized)
  const [brandIDs, categoryIDs] = await Promise.all([
    findMatchingTaxonomyIDs(payload, 'brands', pattern),
    findMatchingTaxonomyIDs(payload, 'categories', pattern),
  ])
  const petType = matchingPetType(normalized)
  const matches: Where[] = [
    { name: { contains: pattern } },
    { slug: { contains: pattern } },
    { sku: { contains: pattern } },
    ...(brandIDs.length ? [{ brand: { in: brandIDs } }] : []),
    ...(categoryIDs.length ? [{ categories: { in: categoryIDs } }] : []),
    ...(petType ? [{ petTypes: { in: [petType] } }] : []),
  ]
  const result = await auditPayloadResult({
    operation: 'storefront-product-search',
    collection: 'products',
    caller: 'searchStorefrontProducts',
    route: '/api/store/search',
    depth: 1,
    limit: SEARCH_LIMIT,
  }, () => payload.find({
    collection: 'products',
    where: {
      and: [
        { status: { equals: 'active' } },
        { or: matches },
      ],
    },
    depth: 1,
    limit: SEARCH_LIMIT,
    page: 1,
    overrideAccess: false,
    sort: 'name',
    select: SEARCH_SELECT,
  }))
  return [...new Map(result.docs.map((document) => {
    const product = mapStorefrontSearchProduct(document as PayloadProduct)
    return [product.id, product] as const
  })).values()]
}

type StorefrontArchiveFacet = {
  id: string
  name: string
  price: number
  compareAtPrice?: number
  featured?: boolean
  featuredOrder?: number
  createdAt?: string
}

type ArchiveFacetSource = StorefrontProductArchiveRequest['source'] | 'catalog'
const MAX_ARCHIVE_PRODUCTS = 60
const ARCHIVE_FACET_SELECT = {
  name: true,
  price: true,
  compareAtPrice: true,
  featured: true,
  featuredOrder: true,
  createdAt: true,
} as const

function mapStorefrontArchiveFacet(document: PayloadProduct): StorefrontArchiveFacet {
  return {
    id: String(document.id),
    name: document.name,
    price: document.price,
    ...(typeof document.compareAtPrice === 'number' ? { compareAtPrice: document.compareAtPrice } : {}),
    ...(document.featured ? { featured: true } : {}),
    ...(typeof document.featuredOrder === 'number' ? { featuredOrder: document.featuredOrder } : {}),
    ...(document.createdAt ? { createdAt: document.createdAt } : {}),
  }
}

async function readStorefrontArchiveFacets(source: ArchiveFacetSource, limit: number): Promise<StorefrontArchiveFacet[]> {
  const safeLimit = Math.min(MAX_ARCHIVE_PRODUCTS, Math.max(1, limit))
  const where: Where = {
    and: [
      { status: { equals: 'active' } },
      ...(source === 'featured' ? [{ featured: { equals: true } }] : []),
      ...(source === 'offers' ? [{ compareAtPrice: { greater_than: 0 } }] : []),
    ],
  }
  const payload = await getPayloadClient(`getStorefrontArchiveFacets:${source}`)
  const result = await auditPayloadResult({
    operation: `storefront-archive-facets:${source}`,
    collection: 'products',
    caller: 'getStorefrontArchiveProducts',
    depth: 0,
    limit: safeLimit,
  }, () => payload.find({
    collection: 'products',
    where,
    depth: 0,
    limit: safeLimit,
    pagination: false,
    overrideAccess: false,
    sort: source === 'latest' ? '-createdAt' : 'name',
    select: ARCHIVE_FACET_SELECT,
  }))
  return result.docs.map((document) => mapStorefrontArchiveFacet(document as PayloadProduct))
}

function archiveIDs(facetsBySource: ReadonlyMap<ArchiveFacetSource, StorefrontArchiveFacet[]>, requests: StorefrontProductArchiveRequest[]): string[] {
  const featured = facetsBySource.get('featured') ?? []
  const fallback = facetsBySource.get('catalog') ?? []
  const selected: string[] = []
  const seen = new Set<string>()
  for (const request of requests) {
    const limit = Math.min(12, Math.max(1, request.limit))
    const candidates = request.source === 'manual'
      ? (request.productIDs ?? []).map((id) => ({ id }))
      : request.source === 'featured'
        ? [...(featured.length ? featured : fallback)].sort((a, b) => (a.featuredOrder ?? Number.MAX_SAFE_INTEGER) - (b.featuredOrder ?? Number.MAX_SAFE_INTEGER) || a.name.localeCompare(b.name, 'en'))
        : request.source === 'offers'
          ? (facetsBySource.get('offers') ?? []).filter((product) => typeof product.compareAtPrice === 'number' && product.compareAtPrice > product.price)
          : facetsBySource.get('latest') ?? []
    for (const candidate of candidates.slice(0, limit)) {
      if (seen.has(candidate.id) || selected.length >= MAX_ARCHIVE_PRODUCTS) continue
      seen.add(candidate.id)
      selected.push(candidate.id)
    }
  }
  return selected
}

async function readStorefrontArchiveProducts(ids: string[]): Promise<Product[]> {
  return readStorefrontCardProducts(ids, 'getStorefrontArchiveProducts')
}

const cachedStorefrontArchiveProducts = cachePublicReader('archive-card-products', readStorefrontArchiveProducts, {
  tags: [PUBLIC_CACHE_TAGS.catalog, PUBLIC_CACHE_TAGS.brands, PUBLIC_CACHE_TAGS.categories],
  revalidate: PUBLIC_CACHE_TTLS.catalog,
})

export const getStorefrontArchiveProducts = cache(async (requests: StorefrontProductArchiveRequest[]): Promise<Product[]> => {
  const normalized = requests.map((request) => ({
    source: request.source,
    productIDs: request.productIDs?.map(String),
    limit: Math.min(12, Math.max(1, Number(request.limit) || 1)),
  }))
  const facetsBySource = new Map<ArchiveFacetSource, StorefrontArchiveFacet[]>()
  for (const source of [...new Set(normalized.filter((request) => request.source !== 'manual').map((request) => request.source))]) {
    const limit = normalized.filter((request) => request.source === source).reduce((total, request) => total + request.limit, 0)
    facetsBySource.set(source, await readStorefrontArchiveFacets(source, limit))
  }
  if (facetsBySource.has('featured') && !facetsBySource.get('featured')?.length) {
    const limit = normalized.filter((request) => request.source === 'featured').reduce((total, request) => total + request.limit, 0)
    facetsBySource.set('catalog', await readStorefrontArchiveFacets('catalog', limit))
  }
  const ids = archiveIDs(facetsBySource, normalized)
  return cachedStorefrontArchiveProducts(ids)
})

function relationID(value: unknown): string | number | undefined {
  if (typeof value === 'string' || typeof value === 'number') return value
  if (value && typeof value === 'object' && 'id' in value) {
    const id = (value as { id?: unknown }).id
    return typeof id === 'string' || typeof id === 'number' ? id : undefined
  }
  return undefined
}

export async function getStorefrontCartRecommendationCandidates(productIDs: string[]): Promise<Product[]> {
  const ids = [...new Set(productIDs.map((id) => id.trim()).filter(Boolean))].slice(0, 10)
  if (!ids.length) return []

  const payload = await getPayloadClient('getStorefrontCartRecommendationCandidates')
  const context = await auditPayloadResult({
    operation: 'storefront-cart-recommendation-context',
    collection: 'products',
    caller: 'getStorefrontCartRecommendationCandidates',
    route: '/api/store/recommendations',
    depth: 0,
    limit: ids.length,
  }, () => payload.find({
    collection: 'products',
    where: { and: [{ status: { equals: 'active' } }, { id: { in: ids } }] },
    depth: 0,
    limit: ids.length,
    pagination: false,
    overrideAccess: false,
    select: { slug: true, brand: true, categories: true, petTypes: true },
  }))
  const contextDocuments = context.docs as unknown as PayloadProduct[]
  const brands = [...new Set(contextDocuments.map((document) => relationID(document.brand)).filter((id): id is string | number => id != null))]
  const categories = [...new Set(contextDocuments.flatMap((document) => (document.categories ?? []).map(relationID).filter((id): id is string | number => id != null)))]
  const petTypes = [...new Set(contextDocuments.flatMap((document) => document.petTypes ?? []))]
  const slugs = contextDocuments.map((document) => document.slug)
  const matches: Where[] = [
    ...(brands.length ? [{ brand: { in: brands } }] : []),
    ...(categories.length ? [{ categories: { in: categories } }] : []),
    ...(petTypes.length ? [{ petTypes: { in: petTypes } }] : []),
  ]
  if (!matches.length) return []

  const result = await auditPayloadResult({
    operation: 'storefront-cart-recommendation-candidates',
    collection: 'products',
    caller: 'getStorefrontCartRecommendationCandidates',
    route: '/api/store/recommendations',
    depth: 1,
    limit: 24,
  }, () => payload.find({
    collection: 'products',
    where: {
      and: [
        { status: { equals: 'active' } },
        ...(slugs.length ? [{ slug: { not_in: slugs } }] : []),
        { or: matches },
      ],
    },
    depth: 1,
    limit: 24,
    pagination: false,
    overrideAccess: false,
    sort: 'name',
    select: CATALOG_SELECT,
  }))
  return result.docs
    .map((document) => mapStorefrontProduct(document as PayloadProduct))
    .filter((product) => product.inStock)
}

async function readStorefrontProductDocument(slug: string): Promise<PayloadProduct | undefined> {
  const payload = await getPayloadClient('getStorefrontProductDocument')
  const result = await auditPayloadResult({
    operation: 'storefront-product-detail',
    collection: 'products',
    caller: 'getStorefrontProductDocument',
    depth: 1,
    limit: 1,
  }, () => payload.find({
    collection: 'products',
    where: { and: [{ slug: { equals: slug } }, { status: { equals: 'active' } }] },
    depth: 1,
    limit: 1,
    pagination: false,
    overrideAccess: false,
    select: PRODUCT_DETAIL_SELECT,
  }))
  return result.docs[0] as PayloadProduct | undefined
}

const getStorefrontProductDocument = cache(async (slug: string): Promise<PayloadProduct | undefined> => {
  const cached = cachePublicReader('product-detail', readStorefrontProductDocument, {
    tags: productPublicTags(slug),
    revalidate: PUBLIC_CACHE_TTLS.productDetails,
  })
  return cached(slug)
})

export const getStorefrontProductBySlug = cache(async (slug: string): Promise<Product | undefined> => {
  const document = await getStorefrontProductDocument(slug)
  return document ? mapStorefrontProduct(document) : undefined
})

export const getStorefrontProductDocuments = cache(async (slug: string): Promise<PayloadProduct | undefined> => {
  return getStorefrontProductDocument(slug)
})

async function readStorefrontBrands(): Promise<string[]> {
  const payload = await getPayloadClient('getStorefrontBrands')
  const result = await auditPayloadResult({
    operation: 'storefront-brands',
    collection: 'brands',
    caller: 'getStorefrontBrands',
    depth: 0,
    limit: 1000,
  }, () => payload.find({
    collection: 'brands',
    depth: 0,
    limit: 1000,
    pagination: false,
    overrideAccess: false,
    sort: 'name',
    select: { name: true },
  }))
  return result.docs.map((brand) => brand.name)
}

const cachedStorefrontBrands = cachePublicReader('brand-directory', readStorefrontBrands, {
  tags: [PUBLIC_CACHE_TAGS.brands, PUBLIC_CACHE_TAGS.sitemap],
  revalidate: PUBLIC_CACHE_TTLS.taxonomy,
})

export const getStorefrontBrands = cache(async (): Promise<string[]> => cachedStorefrontBrands())

type RelatedProductsQuery = {
  excludeSlug: string
  brandID?: string | number
  petTypes: string[]
  categoryIDs: Array<string | number>
  limit: number
}

async function readStorefrontRelatedProducts(query: RelatedProductsQuery): Promise<Product[]> {
  const matches: Where[] = []
  if (query.brandID != null) matches.push({ brand: { equals: query.brandID } })
  if (query.petTypes.length) matches.push({ petTypes: { in: query.petTypes } })
  if (query.categoryIDs.length) matches.push({ categories: { in: query.categoryIDs } })
  if (!matches.length) return []

  const payload = await getPayloadClient('getStorefrontRelatedProducts')
  const result = await auditPayloadResult({
    operation: 'storefront-recommendations',
    collection: 'products',
    caller: 'getStorefrontRelatedProducts',
    depth: 1,
    limit: query.limit,
  }, () => payload.find({
    collection: 'products',
    where: {
      and: [
        { status: { equals: 'active' } },
        { slug: { not_equals: query.excludeSlug } },
        { or: matches },
      ],
    },
    depth: 1,
    limit: query.limit,
    pagination: false,
    overrideAccess: false,
    sort: 'name',
    select: CATALOG_SELECT,
  }))
  return result.docs.map((document) => mapStorefrontProduct(document as PayloadProduct))
}

const cachedStorefrontRelatedProducts = cachePublicReader('product-recommendations', readStorefrontRelatedProducts, {
  tags: [PUBLIC_CACHE_TAGS.catalog, PUBLIC_CACHE_TAGS.productDetails, PUBLIC_CACHE_TAGS.brands, PUBLIC_CACHE_TAGS.categories],
  revalidate: PUBLIC_CACHE_TTLS.productDetails,
})

export const getStorefrontRelatedProducts = cache(async (
  excludeSlug: string,
  brandID: string | number | undefined,
  brandName: string,
  petTypes: string[],
  categoryIDs: Array<string | number>,
  limit = 4,
): Promise<Product[]> => {
  const safeLimit = Math.min(12, Math.max(1, limit))
  const candidates = await cachedStorefrontRelatedProducts({
    excludeSlug,
    brandID,
    petTypes,
    categoryIDs,
    limit: Math.min(24, Math.max(8, safeLimit * 4)),
  })
  const petKeys = new Set(petTypes.map((pet) => pet.toLocaleLowerCase()))
  return candidates
    .map((product, index) => {
      const candidatePets = product.petTypes?.length ? product.petTypes : [product.category]
      return {
        product,
        index,
        petMatch: candidatePets.some((pet) => petKeys.has(pet.toLocaleLowerCase())) ? 1 : 0,
        brandMatch: product.brand === brandName ? 1 : 0,
      }
    })
    .filter(({ product }) => product.inStock)
    .sort((a, b) => b.petMatch - a.petMatch || b.brandMatch - a.brandMatch || a.index - b.index)
    .slice(0, safeLimit)
    .map(({ product }) => product)
})
