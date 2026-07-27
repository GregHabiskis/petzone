import type { Metadata } from 'next'
import { normalizeMediaURL } from './media-url'

const FALLBACK_TITLE = 'Pet Zone - Pet Food, Accessories & Care in Bangladesh'
const FALLBACK_DESCRIPTION = 'Authentic pet food, medicine, accessories and trusted vet care across Bangladesh.'

type MediaValue = { url?: string | null } | string | number | null | undefined
type SeoValue = {
  title?: string | null
  description?: string | null
  image?: MediaValue
  canonical?: string | null
  noIndex?: boolean | null
}
type ContentValue = {
  title: string
  excerpt?: string | null
  seo?: SeoValue
}
type SettingsValue = {
  defaultSeo?: {
    title?: string | null
    description?: string | null
    image?: MediaValue
  }
}

function mediaURL(value: MediaValue): string | undefined {
  if (typeof value === 'string') return normalizeMediaURL(value)
  return value && typeof value === 'object' ? normalizeMediaURL(value.url) : undefined
}

export function normalizeCanonical(value: string | null | undefined, fallback: string, siteURL = process.env.NEXT_PUBLIC_SITE_URL): string {
  const candidate = value?.trim()
  if (!candidate) return fallback
  if (candidate.startsWith('/') && !candidate.startsWith('//')) return candidate
  if (!siteURL) return fallback

  try {
    const canonical = new URL(candidate)
    const site = new URL(siteURL)
    return canonical.protocol === 'https:' && canonical.host === site.host ? canonical.href : fallback
  } catch {
    return fallback
  }
}

export function validateCanonical(value: string | null | undefined): true | string {
  if (!value) return true
  return normalizeCanonical(value, '') ? true : 'Use a root-relative URL or an HTTPS URL on this site.'
}

export function normalizeFooterURL(value: string | null | undefined): string | undefined {
  const candidate = value?.trim()
  if (!candidate) return undefined
  if (candidate.startsWith('/') && !candidate.startsWith('//')) return candidate
  try {
    const url = new URL(candidate)
    return url.protocol === 'https:' ? url.href : undefined
  } catch {
    return undefined
  }
}

export function validateFooterURL(value: string | null | undefined): true | string {
  return !value || normalizeFooterURL(value) ? true : 'Use a root-relative URL or a full HTTPS URL.'
}

export function siteSettingsMetadata(settings: SettingsValue, siteURL = process.env.NEXT_PUBLIC_SITE_URL): Metadata {
  const title = settings.defaultSeo?.title?.trim() || FALLBACK_TITLE
  const description = settings.defaultSeo?.description?.trim() || FALLBACK_DESCRIPTION
  const image = mediaURL(settings.defaultSeo?.image)

  return {
    ...(siteURL ? { metadataBase: new URL(siteURL) } : {}),
    title: { default: title, template: '%s | Pet Zone' },
    description,
    openGraph: {
      siteName: 'Pet Zone',
      type: 'website',
      locale: 'en_BD',
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
    robots: { index: true, follow: true },
  }
}

export function contentMetadata(
  document: ContentValue,
  options: {
    canonical: string
    type?: 'website' | 'article'
    defaults?: SettingsValue
    siteURL?: string
  },
): Metadata {
  const title = document.seo?.title?.trim() || document.title.trim()
  const description = document.seo?.description?.trim()
    || document.excerpt?.trim()
    || options.defaults?.defaultSeo?.description?.trim()
  const image = mediaURL(document.seo?.image) || mediaURL(options.defaults?.defaultSeo?.image)
  const canonical = normalizeCanonical(document.seo?.canonical, options.canonical, options.siteURL)
  const noIndex = Boolean(document.seo?.noIndex)

  return {
    title: { absolute: title },
    ...(description ? { description } : {}),
    alternates: { canonical },
    robots: { index: !noIndex, follow: !noIndex },
    openGraph: {
      title,
      ...(description ? { description } : {}),
      type: options.type || 'website',
      ...(image ? { images: [image] } : {}),
    },
  }
}

export function utilityMetadata(title: string): Metadata {
  return { title, robots: { index: false, follow: false } }
}

export async function pageMetadata(
  slug: string,
  fallback: { title: string; description?: string; canonical?: string },
): Promise<Metadata> {
  const [{ getStorefrontPage }, { getStorefrontSettings }] = await Promise.all([
    import('./storefront-content'),
    import('./storefront-settings'),
  ])
  const [page, settings] = await Promise.all([getStorefrontPage(slug), getStorefrontSettings()])
  return contentMetadata(page || fallback, {
    canonical: fallback.canonical || (slug === 'home' ? '/' : `/${slug}`),
    defaults: settings,
  })
}
