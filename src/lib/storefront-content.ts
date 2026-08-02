import { cache } from 'react'
import type { Page, Post } from '@/payload-types'
import { auditPayloadResult } from './egress-audit'
import { cachePublicReader, pagePublicTags, postPublicTags, PUBLIC_CACHE_TAGS, PUBLIC_CACHE_TTLS } from './public-cache'

export type StorefrontPostSummary = Pick<Post, 'id' | 'title' | 'slug' | 'category' | 'excerpt' | 'featuredImage' | 'publishedAt' | 'updatedAt'>

const PAGE_SELECT = {
  title: true,
  slug: true,
  heroImage: true,
  hero: true,
  content: true,
  layout: true,
  seo: true,
} as const

const POST_LIST_SELECT = {
  title: true,
  slug: true,
  category: true,
  excerpt: true,
  featuredImage: true,
  publishedAt: true,
  updatedAt: true,
} as const

const POST_DETAIL_SELECT = {
  title: true,
  slug: true,
  category: true,
  excerpt: true,
  content: true,
  featuredImage: true,
  publishedAt: true,
  seo: true,
  updatedAt: true,
} as const

const PUBLIC_MEDIA_POPULATE = {
  media: {
    alt: true,
    url: true,
    thumbnailURL: true,
    width: true,
    height: true,
    sizes: {
      thumbnail: { url: true },
      card: { url: true },
      hero: { url: true },
    },
  },
} as const

async function payloadClient() {
  const [{ getPayload }, { default: config }] = await Promise.all([
    import('payload'),
    import('@payload-config'),
  ])
  return getPayload({ config })
}

async function readStorefrontPage(slug: string): Promise<Page | undefined> {
  const payload = await payloadClient()
  const result = await auditPayloadResult({
    operation: 'storefront-page',
    collection: 'pages',
    caller: 'getStorefrontPage',
    depth: 1,
    limit: 1,
  }, () => payload.find({
    collection: 'pages',
    where: { and: [{ slug: { equals: slug } }, { _status: { equals: 'published' } }] },
    depth: 1,
    limit: 1,
    pagination: false,
    overrideAccess: false,
    select: PAGE_SELECT,
    populate: PUBLIC_MEDIA_POPULATE,
  }))
  return result.docs[0] as Page | undefined
}

export const getStorefrontPage = cache(async (slug: string): Promise<Page | undefined> => {
  const cached = cachePublicReader('page-detail', readStorefrontPage, {
    tags: pagePublicTags(slug),
    revalidate: PUBLIC_CACHE_TTLS.content,
  })
  return cached(slug)
})

async function readStorefrontPosts(): Promise<StorefrontPostSummary[]> {
  const payload = await payloadClient()
  const result = await auditPayloadResult({
    operation: 'storefront-posts',
    collection: 'posts',
    caller: 'getStorefrontPosts',
    depth: 1,
    limit: 100,
  }, () => payload.find({
    collection: 'posts',
    where: { _status: { equals: 'published' } },
    depth: 1,
    limit: 100,
    pagination: false,
    overrideAccess: false,
    sort: '-publishedAt',
    select: POST_LIST_SELECT,
    populate: PUBLIC_MEDIA_POPULATE,
  }))
  return result.docs as unknown as StorefrontPostSummary[]
}

const cachedStorefrontPosts = cachePublicReader('post-list', readStorefrontPosts, {
  tags: [PUBLIC_CACHE_TAGS.posts, PUBLIC_CACHE_TAGS.sitemap],
  revalidate: PUBLIC_CACHE_TTLS.content,
})

export const getStorefrontPosts = cache(async (): Promise<StorefrontPostSummary[]> => cachedStorefrontPosts())

async function readStorefrontPost(slug: string): Promise<Post | undefined> {
  const payload = await payloadClient()
  const result = await auditPayloadResult({
    operation: 'storefront-post-detail',
    collection: 'posts',
    caller: 'getStorefrontPost',
    depth: 1,
    limit: 1,
  }, () => payload.find({
    collection: 'posts',
    where: { and: [{ slug: { equals: slug } }, { _status: { equals: 'published' } }] },
    depth: 1,
    limit: 1,
    pagination: false,
    overrideAccess: false,
    select: POST_DETAIL_SELECT,
    populate: PUBLIC_MEDIA_POPULATE,
  }))
  return result.docs[0] as Post | undefined
}

export const getStorefrontPost = cache(async (slug: string): Promise<Post | undefined> => {
  const cached = cachePublicReader('post-detail', readStorefrontPost, {
    tags: postPublicTags(slug),
    revalidate: PUBLIC_CACHE_TTLS.content,
  })
  return cached(slug)
})
