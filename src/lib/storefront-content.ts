import { cache } from 'react'
import type { Page, Post } from '@/payload-types'

async function payloadClient() {
  const [{ getPayload }, { default: config }] = await Promise.all([
    import('payload'),
    import('@payload-config'),
  ])
  return getPayload({ config })
}

export const getStorefrontPage = cache(async (slug: string): Promise<Page | undefined> => {
  const payload = await payloadClient()
  const query = {
    collection: 'pages' as const,
    where: { slug: { equals: slug } },
    depth: 1,
    limit: 1,
    overrideAccess: false,
  }
  const result = await payload.find(query)
  return result.docs[0]
})

export const getStorefrontPosts = cache(async (): Promise<Post[]> => {
  const payload = await payloadClient()
  const result = await payload.find({
    collection: 'posts',
    depth: 1,
    limit: 100,
    overrideAccess: false,
    sort: '-publishedAt',
  })
  return result.docs
})

export const getStorefrontPost = cache(async (slug: string): Promise<Post | undefined> => {
  const posts = await getStorefrontPosts()
  return posts.find((post) => post.slug === slug)
})
