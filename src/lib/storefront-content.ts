import { cache } from 'react'
import type { Page, Post } from '@/payload-types'
import { auditPayloadResult } from './egress-audit'
import { getPayloadClient } from './payload-client'
import { cachePublicReader, pagePublicTags, postPublicTags, PUBLIC_CACHE_TAGS, PUBLIC_CACHE_TTLS } from './public-cache'

export type StorefrontPostSummary = Pick<Post, 'id' | 'title' | 'slug' | 'category' | 'excerpt' | 'publishedAt' | 'updatedAt'>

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
async function readStorefrontPage(slug: string): Promise<Page | undefined> {
  const payload = await getPayloadClient('getStorefrontPage')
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

const DEFAULT_POST_LIST_LIMIT = 100
const MAX_POST_LIST_LIMIT = 100

function postListLimit(value: number): number {
  return Math.min(MAX_POST_LIST_LIMIT, Math.max(1, Number.isInteger(value) ? value : DEFAULT_POST_LIST_LIMIT))
}

async function readStorefrontPosts(limit = DEFAULT_POST_LIST_LIMIT): Promise<StorefrontPostSummary[]> {
  const safeLimit = postListLimit(limit)
  const payload = await getPayloadClient('getStorefrontPosts')
  const result = await auditPayloadResult({
    operation: 'storefront-posts',
    collection: 'posts',
    caller: 'getStorefrontPosts',
    depth: 1,
    limit: safeLimit,
  }, () => payload.find({
    collection: 'posts',
    where: { _status: { equals: 'published' } },
    depth: 1,
    limit: safeLimit,
    pagination: false,
    overrideAccess: false,
    sort: '-publishedAt',
    select: POST_LIST_SELECT,
  }))
  return result.docs as unknown as StorefrontPostSummary[]
}

const cachedStorefrontPosts = cachePublicReader('post-list', readStorefrontPosts, {
  tags: [PUBLIC_CACHE_TAGS.posts, PUBLIC_CACHE_TAGS.sitemap],
  revalidate: PUBLIC_CACHE_TTLS.content,
})

export const getStorefrontPosts = cache(async (limit = DEFAULT_POST_LIST_LIMIT): Promise<StorefrontPostSummary[]> => cachedStorefrontPosts(postListLimit(limit)))

async function readStorefrontPost(slug: string): Promise<Post | undefined> {
  const payload = await getPayloadClient('getStorefrontPost')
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
