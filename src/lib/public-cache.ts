import { revalidateTag, unstable_cache } from 'next/cache'

/**
 * Compatibility bridge for Next.js 16 while Cache Components remain disabled.
 * Next.js recommends migrating these readers to `"use cache"` in the future.
 * Cached callbacks must remain independent of cookies, headers, and users.
 */
export const PUBLIC_CACHE_REVALIDATE_SECONDS = 300
export const PUBLIC_CACHE_NAMESPACE = 'petzone-public-v2'

export const PUBLIC_CACHE_TTLS = {
  catalog: 300,
  productDetails: 300,
  taxonomy: 900,
  content: 900,
  siteSettings: 600,
  shipping: 600,
  sitemap: 1800,
} as const

export const PUBLIC_CACHE_TAGS = {
  catalog: 'public:catalog',
  productDetails: 'public:product-details',
  brands: 'public:brands',
  categories: 'public:categories',
  pages: 'public:pages',
  posts: 'public:posts',
  siteSettings: 'public:site-settings',
  shipping: 'public:shipping',
  popups: 'public:popups',
  sitemap: 'public:sitemap',
} as const

type PublicReader<TArgs extends unknown[], TResult> = (...args: TArgs) => Promise<TResult>
type PublicCacheProfile = 'max' | { expire: number }

export function cachePublicReader<TArgs extends unknown[], TResult>(
  key: string,
  reader: PublicReader<TArgs, TResult>,
  options: { tags: readonly string[]; revalidate?: number },
): PublicReader<TArgs, TResult> {
  // Unit tests exercise query construction with mocked Payload clients. The
  // real cross-request cache is verified through separate HTTP requests.
  if (process.env.NODE_ENV === 'test') return reader

  const cached = unstable_cache(reader, [PUBLIC_CACHE_NAMESPACE, key], {
    revalidate: options.revalidate ?? PUBLIC_CACHE_REVALIDATE_SECONDS,
    tags: [...new Set(options.tags)],
  })
  return cached as PublicReader<TArgs, TResult>
}

export function productPublicTags(slug?: string | null): string[] {
  return [
    PUBLIC_CACHE_TAGS.catalog,
    PUBLIC_CACHE_TAGS.productDetails,
    PUBLIC_CACHE_TAGS.sitemap,
    ...(slug ? [`public:product:${slug}`] : []),
  ]
}

export function brandPublicTags(slug?: string | null): string[] {
  return [
    PUBLIC_CACHE_TAGS.brands,
    PUBLIC_CACHE_TAGS.catalog,
    PUBLIC_CACHE_TAGS.productDetails,
    PUBLIC_CACHE_TAGS.sitemap,
    ...(slug ? [`public:brand:${slug}`] : []),
  ]
}

export function categoryPublicTags(slug?: string | null): string[] {
  return [
    PUBLIC_CACHE_TAGS.categories,
    PUBLIC_CACHE_TAGS.catalog,
    PUBLIC_CACHE_TAGS.productDetails,
    PUBLIC_CACHE_TAGS.sitemap,
    ...(slug ? [`public:category:${slug}`] : []),
  ]
}

export function pagePublicTags(slug?: string | null): string[] {
  return [
    PUBLIC_CACHE_TAGS.pages,
    PUBLIC_CACHE_TAGS.sitemap,
    ...(slug ? [`public:page:${slug}`] : []),
  ]
}

export function postPublicTags(slug?: string | null): string[] {
  return [
    PUBLIC_CACHE_TAGS.posts,
    PUBLIC_CACHE_TAGS.sitemap,
    ...(slug ? [`public:post:${slug}`] : []),
  ]
}

/**
 * Cache invalidation is best-effort and never changes the result of a
 * successful Payload mutation. Failures are observable through a safe,
 * tag-only log and the conservative TTL remains the fallback.
 */
export function invalidatePublicTags(tags: readonly string[], profile: PublicCacheProfile = 'max'): void {
  for (const tag of new Set(tags)) {
    try {
      revalidateTag(tag, profile)
    } catch {
      console.error(JSON.stringify({ event: 'public-cache-invalidation-failed', tag }))
    }
  }
}

export function invalidateAllPublicTags(profile: PublicCacheProfile = 'max'): void {
  invalidatePublicTags(Object.values(PUBLIC_CACHE_TAGS), profile)
}
