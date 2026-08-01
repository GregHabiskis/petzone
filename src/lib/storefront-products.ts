import { cache } from 'react'
import type { Where } from 'payload'
import type { Brand, Media, Product as PayloadProduct } from '@/payload-types'
import type { Product, ProductImage, ProductOptionGroups } from './commerce'
import { auditPayloadResult } from './egress-audit'
import { FALLBACK_PRODUCT_IMAGE, normalizeMediaURL } from './media-url'
import { cachePublicReader, productPublicTags, PUBLIC_CACHE_TAGS } from './public-cache'

/** Catalog cards/search never need Lexical bodies — keep the Netlify payload small. */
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

const CATALOG_RELATION_POPULATE = {
  brands: { name: true },
  categories: { name: true },
  media: {
    url: true,
    sizes: {
      card: { url: true },
    },
  },
} as const

const DETAIL_RELATION_POPULATE = {
  brands: { name: true },
  categories: { name: true },
  media: {
    alt: true,
    url: true,
    thumbnailURL: true,
    width: true,
    height: true,
    sizes: {
      thumbnail: { url: true },
      card: { url: true },
    },
  },
} as const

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

function relationshipName(value: number | Brand | null | undefined): string | undefined {
  return value && typeof value === 'object' ? value.name : undefined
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
  const variants = (document.variants ?? []).flatMap((variant) => {
    if (!variant.id || !variant.name || !variant.sku || variant.price == null || variant.weightGrams == null || variant.stock == null) return []
    const image = mediaImage(variant.image)
    const options = optionMap(variant.options)
    return [{ id: variant.id, name: variant.name, sku: variant.sku, price: variant.price, weightGrams: variant.weightGrams, stock: variant.stock, inStock: variant.stock > 0, ...(typeof variant.compareAtPrice === 'number' ? { compareAtPrice: variant.compareAtPrice } : {}), ...(options ? { options } : {}), ...(image ? { image } : {}) }]
  })
  const seoImage = mediaURL(document.seo?.image)
  const petTypes = Array.isArray(document.petTypes)
    ? document.petTypes.filter((pet): pet is NonNullable<typeof pet> => Boolean(pet))
    : []
  const category = petTypes[0]
    ?? document.categories?.map(relationshipName).find(Boolean)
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
  const [{ getPayload }, { default: config }] = await Promise.all([
    import('payload'),
    import('@payload-config'),
  ])
  const payload = await getPayload({ config })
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
    populate: CATALOG_RELATION_POPULATE,
  }))
  return result.docs.map((document) => mapStorefrontProduct(document as PayloadProduct))
}

const cachedStorefrontProducts = cachePublicReader('catalog-products', readStorefrontProducts, {
  tags: [PUBLIC_CACHE_TAGS.catalog, PUBLIC_CACHE_TAGS.brands, PUBLIC_CACHE_TAGS.categories, PUBLIC_CACHE_TAGS.sitemap],
})

export const getStorefrontProducts = cache(async (): Promise<Product[]> => cachedStorefrontProducts())

async function readStorefrontSearchProducts(): Promise<StorefrontSearchProduct[]> {
  const [{ getPayload }, { default: config }] = await Promise.all([
    import('payload'),
    import('@payload-config'),
  ])
  const payload = await getPayload({ config })
  const result = await auditPayloadResult({
    operation: 'storefront-search-products',
    collection: 'products',
    caller: 'getStorefrontSearchProducts',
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
    select: { name: true, slug: true, brand: true, categories: true, petTypes: true, price: true, images: true },
    populate: CATALOG_RELATION_POPULATE,
  }))
  return result.docs.map((document) => {
    const product = document as unknown as PayloadProduct
    const petTypes = Array.isArray(product.petTypes)
      ? product.petTypes.filter((pet) => pet.length > 0)
      : []
    const category = petTypes[0]
      ?? product.categories?.map(relationshipName).find(Boolean)
      ?? 'Other'
    const image = (Array.isArray(product.images) ? product.images : [])
      .map((entry) => mediaURL(entry))
      .find(Boolean)
      ?? FALLBACK_PRODUCT_IMAGE
    return {
      id: String(product.id),
      slug: product.slug,
      name: product.name,
      brand: relationshipName(product.brand) ?? 'Unknown brand',
      category,
      ...(petTypes.length ? { petTypes: [...petTypes] } : {}),
      price: product.price,
      image,
    }
  })
}

const cachedStorefrontSearchProducts = cachePublicReader('catalog-search-products', readStorefrontSearchProducts, {
  tags: [PUBLIC_CACHE_TAGS.catalog, PUBLIC_CACHE_TAGS.brands, PUBLIC_CACHE_TAGS.categories],
})

export const getStorefrontSearchProducts = cache(async (): Promise<StorefrontSearchProduct[]> => cachedStorefrontSearchProducts())

async function readStorefrontProductDocument(slug: string): Promise<PayloadProduct | undefined> {
  const [{ getPayload }, { default: config }] = await Promise.all([
    import('payload'),
    import('@payload-config'),
  ])
  const payload = await getPayload({ config })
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
    populate: DETAIL_RELATION_POPULATE,
  }))
  return result.docs[0] as PayloadProduct | undefined
}

const getStorefrontProductDocument = cache(async (slug: string): Promise<PayloadProduct | undefined> => {
  const cached = cachePublicReader('product-detail', readStorefrontProductDocument, {
    tags: productPublicTags(slug),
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
  const [{ getPayload }, { default: config }] = await Promise.all([
    import('payload'),
    import('@payload-config'),
  ])
  const payload = await getPayload({ config })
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

  const [{ getPayload }, { default: config }] = await Promise.all([
    import('payload'),
    import('@payload-config'),
  ])
  const payload = await getPayload({ config })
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
    populate: CATALOG_RELATION_POPULATE,
  }))
  return result.docs.map((document) => mapStorefrontProduct(document as PayloadProduct))
}

const cachedStorefrontRelatedProducts = cachePublicReader('product-recommendations', readStorefrontRelatedProducts, {
  tags: [PUBLIC_CACHE_TAGS.catalog, PUBLIC_CACHE_TAGS.productDetails, PUBLIC_CACHE_TAGS.brands, PUBLIC_CACHE_TAGS.categories],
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
