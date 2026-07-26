import { cache } from 'react'
import type { Brand, Media, Product as PayloadProduct } from '@/payload-types'
import type { Product } from './commerce'

const FALLBACK_IMAGE = '/media/petzone-logo.png'

function relationshipName(value: number | Brand): string | undefined {
  return typeof value === 'object' ? value.name : undefined
}

function mediaURL(value: number | Media | null | undefined): string | undefined {
  return value && typeof value === 'object' ? value.url ?? undefined : undefined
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

function localizedText(en: string | null | undefined, bn: string | null | undefined) {
  if (!en && !bn) return undefined
  const english = en || bn || ''
  return { en: english, bn: bn || english }
}

export function mapStorefrontProduct(english: PayloadProduct, bengali?: PayloadProduct): Product {
  const description = localizedText(
    richTextToPlainText(english.description),
    richTextToPlainText(bengali?.description),
  )
  const shortDescription = localizedText(english.shortDescription, bengali?.shortDescription)
  const seoTitle = localizedText(english.seo?.title, bengali?.seo?.title)
  const seoDescription = localizedText(english.seo?.description, bengali?.seo?.description)
  const seoImage = mediaURL(english.seo?.image)
  const category = english.petTypes?.[0]
    ?? english.categories?.map(relationshipName).find(Boolean)
    ?? 'Other'

  return {
    id: String(english.id),
    slug: english.slug,
    name: localizedText(english.name, bengali?.name)!,
    ...(description ? { description } : {}),
    ...(shortDescription ? { shortDescription } : {}),
    brand: relationshipName(english.brand) ?? 'Unknown brand',
    category,
    price: english.price,
    weightGrams: english.weightGrams,
    ...(typeof english.compareAtPrice === 'number' ? { compareAtPrice: english.compareAtPrice } : {}),
    image: mediaURL(english.images[0]) ?? FALLBACK_IMAGE,
    inStock: english.stock > 0,
    ...(english.compareAtPrice && english.compareAtPrice > english.price ? { badge: 'Sale' } : {}),
    ...(seoTitle || seoDescription || seoImage || english.seo?.canonical
      ? {
          seo: {
            ...(seoTitle ? { title: seoTitle } : {}),
            ...(seoDescription ? { description: seoDescription } : {}),
            ...(seoImage ? { image: seoImage } : {}),
            ...(english.seo?.canonical ? { canonical: english.seo.canonical } : {}),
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
    fallbackLocale: false as const,
    limit: 1000,
    overrideAccess: false,
    sort: 'name',
  }
  const [english, bengali] = await Promise.all([
    payload.find({ ...query, locale: 'en' }),
    payload.find({ ...query, locale: 'bn' }),
  ])
  const bengaliByID = new Map(bengali.docs.map((product) => [product.id, product]))
  return english.docs.map((product) => mapStorefrontProduct(product, bengaliByID.get(product.id)))
})

export const getStorefrontProductBySlug = cache(async (slug: string): Promise<Product | undefined> => {
  const products = await getStorefrontProducts()
  return products.find((product) => product.slug === slug)
})

export const getStorefrontBrands = cache(async (): Promise<string[]> => {
  const [{ getPayload }, { default: config }] = await Promise.all([
    import('payload'),
    import('@payload-config'),
  ])
  const payload = await getPayload({ config })
  const result = await payload.find({
    collection: 'brands',
    locale: 'en',
    depth: 0,
    limit: 1000,
    overrideAccess: false,
    sort: 'name',
  })
  return result.docs.map((brand) => brand.name)
})
