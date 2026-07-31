import { cache } from 'react'
import type { Brand, Media, Product as PayloadProduct } from '@/payload-types'
import type { Product, ProductImage, ProductOptionGroups } from './commerce'
import { FALLBACK_PRODUCT_IMAGE, normalizeMediaURL } from './media-url'

/** Catalog cards/search never need Lexical bodies — keep the Netlify payload small. */
const CATALOG_SELECT = {
  name: true,
  slug: true,
  sku: true,
  shortDescription: true,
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
  variants: true,
  attributes: true,
  seo: true,
  productType: true,
} as const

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

export const getStorefrontProducts = cache(async (): Promise<Product[]> => {
  const [{ getPayload }, { default: config }] = await Promise.all([
    import('payload'),
    import('@payload-config'),
  ])
  const payload = await getPayload({ config })
  const result = await payload.find({
    collection: 'products',
    depth: 1,
    limit: 1000,
    overrideAccess: false,
    sort: 'name',
    select: CATALOG_SELECT,
  })
  return result.docs.map((document) => mapStorefrontProduct(document as PayloadProduct))
})

export const getStorefrontProductBySlug = cache(async (slug: string): Promise<Product | undefined> => {
  const products = await getStorefrontProducts()
  return products.find((product) => product.slug === slug)
})

export const getStorefrontProductDocuments = cache(async (slug: string): Promise<PayloadProduct | undefined> => {
  const [{ getPayload }, { default: config }] = await Promise.all([
    import('payload'),
    import('@payload-config'),
  ])
  const payload = await getPayload({ config })
  const result = await payload.find({
    collection: 'products',
    where: { slug: { equals: slug } },
    depth: 1,
    limit: 1,
    overrideAccess: false,
  })
  return result.docs[0]
})

export const getStorefrontBrands = cache(async (): Promise<string[]> => {
  const [{ getPayload }, { default: config }] = await Promise.all([
    import('payload'),
    import('@payload-config'),
  ])
  const payload = await getPayload({ config })
  const result = await payload.find({
    collection: 'brands',
    depth: 0,
    limit: 1000,
    overrideAccess: false,
    sort: 'name',
  })
  return result.docs.map((brand) => brand.name)
})
