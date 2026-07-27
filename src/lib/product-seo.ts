import type { Metadata } from 'next'
import type { Product } from './commerce'
import { normalizeCanonical } from './metadata'

const DEFAULT_META_DESCRIPTION_FALLBACK =
  'Shop authentic pet products at Pet Zone Bangladesh. Shop now!'

const plainText = (value: string | null | undefined): string => value?.trim() || ''

export function productMetaTitle(
  product: Pick<Product, 'name' | 'seo'>,
): string {
  const override = plainText(product.seo?.title)
  if (override) return override
  const title = plainText(product.name)
  return title ? `${title} - Buy Online on Pet Zone` : 'Buy Online on Pet Zone'
}

export function productMetaDescription(
  product: Pick<Product, 'shortDescription' | 'seo'>,
): string {
  const override = plainText(product.seo?.description)
  if (override) return override
  const short = plainText(product.shortDescription)
  return short ? `${short} Shop now!` : DEFAULT_META_DESCRIPTION_FALLBACK
}

export function productPageMetadata(
  product: Pick<Product, 'name' | 'shortDescription' | 'slug' | 'image' | 'seo'>,
): Metadata {
  const title = productMetaTitle(product)
  const description = productMetaDescription(product)
  const canonical = normalizeCanonical(product.seo?.canonical, `/product/${product.slug}`)
  const ogImage = product.seo?.image?.trim() || product.image

  return {
    title: { absolute: title },
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      type: 'website',
      ...(ogImage ? { images: [ogImage] } : {}),
    },
  }
}
