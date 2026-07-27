import { cache } from 'react'
import type { Brand, Media, Product as PayloadProduct } from '@/payload-types'
import type { Product } from './commerce'
import { normalizeMediaURL } from './media-url'

const FALLBACK_IMAGE = '/media/petzone-logo.png'

function relationshipName(value: number | Brand): string | undefined {
  return typeof value === 'object' ? value.name : undefined
}

function mediaURL(value: number | Media | null | undefined): string | undefined {
  return value && typeof value === 'object' ? normalizeMediaURL(value.url) : undefined
}

function richTextToPlainText(value: unknown): string | undefined {
  if (!value || typeof value !== 'object') return undefined
  const node = value as { root?: unknown; text?: unknown; children?: unknown }
  if (node.root) return richTextToPlainText(node.root)
  if (typeof node.text === 'string') return node.text
  if (!Array.isArray(node.children)) return undefined
  const text = node.children.map(richTextToPlainText).filter(Boolean).join(' ').trim()
  return text || undefined
}

export function mapStorefrontProduct(document: PayloadProduct): Product {
  const variants = (document.variants ?? []).flatMap((variant) => {
    if (!variant.id || !variant.name || !variant.sku || variant.price == null || variant.weightGrams == null || variant.stock == null) return []
    return [{ id: variant.id, name: variant.name, sku: variant.sku, price: variant.price, weightGrams: variant.weightGrams, stock: variant.stock, inStock: variant.stock > 0, ...(typeof variant.compareAtPrice === 'number' ? { compareAtPrice: variant.compareAtPrice } : {}) }]
  })
  const description = richTextToPlainText(document.description)
  const seoImage = mediaURL(document.seo?.image)
  const category = document.petTypes?.[0]
    ?? document.categories?.map(relationshipName).find(Boolean)
    ?? 'Other'

  return {
    id: String(document.id),
    slug: document.slug,
    sku: document.sku,
    name: document.name,
    ...(description ? { description } : {}),
    ...(document.shortDescription ? { shortDescription: document.shortDescription } : {}),
    brand: relationshipName(document.brand) ?? 'Unknown brand',
    category,
    price: variants.length ? Math.min(...variants.map((variant) => variant.price)) : document.price,
    weightGrams: document.weightGrams,
    ...(typeof document.compareAtPrice === 'number' ? { compareAtPrice: document.compareAtPrice } : {}),
    image: mediaURL(document.images[0]) ?? FALLBACK_IMAGE,
    inStock: variants.length ? variants.some((variant) => variant.inStock) : document.stock > 0,
    ...(document.featured ? { featured: true } : {}),
    ...(typeof document.featuredOrder === 'number' ? { featuredOrder: document.featuredOrder } : {}),
    ...(variants.length ? { variants } : {}),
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
  const query = {
    collection: 'products' as const,
    depth: 1,
    limit: 1000,
    overrideAccess: false,
    sort: 'name',
  }
  const result = await payload.find(query)
  return result.docs.map(mapStorefrontProduct)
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
  const query = {
    collection: 'products' as const,
    where: { slug: { equals: slug } },
    depth: 1,
    limit: 1,
    overrideAccess: false,
  }
  const result = await payload.find(query)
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
