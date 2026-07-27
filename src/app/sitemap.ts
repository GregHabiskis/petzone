import type { MetadataRoute } from 'next'

export const dynamic = 'force-dynamic'

type SitemapDocument = { slug: string; updatedAt: string }
type SitemapDocuments = { pages: SitemapDocument[]; posts: SitemapDocument[]; products: SitemapDocument[] }

const PAGE_ROUTES: Record<string, string> = {
  home: '/',
  shop: '/shop',
  brands: '/brands',
  blog: '/blog',
  'offer-zone': '/offer-zone',
  'vet-care': '/vet-care',
  about: '/about',
  'return-and-refund-policy': '/return-and-refund-policy',
  'terms-and-conditions': '/terms-and-conditions',
  'privacy-policy': '/privacy-policy',
}
const STATIC_PUBLIC_ROUTES = ['/shop', '/brands', '/blog']

export function buildSitemap(baseURL: string, documents: SitemapDocuments): MetadataRoute.Sitemap {
  const base = baseURL.replace(/\/$/, '')
  const pageRoutes = documents.pages.flatMap((page) => {
    const route = PAGE_ROUTES[page.slug]
    if (!route) return []
    return [{
      url: `${base}${route}`,
      lastModified: new Date(page.updatedAt),
      changeFrequency: page.slug === 'home' ? 'daily' as const : 'weekly' as const,
      priority: page.slug === 'home' ? 1 : 0.8,
    }]
  })
  const pageURLs = new Set(pageRoutes.map(({ url }) => url))

  return [
    ...pageRoutes,
    ...STATIC_PUBLIC_ROUTES.flatMap((route) => pageURLs.has(`${base}${route}`) ? [] : [{ url: `${base}${route}`, changeFrequency: 'weekly' as const, priority: 0.8 }]),
    ...documents.products.map((product) => ({ url: `${base}/product/${product.slug}`, lastModified: new Date(product.updatedAt), changeFrequency: 'weekly' as const, priority: 0.7 })),
    ...documents.posts.map((post) => ({ url: `${base}/blog/${post.slug}`, lastModified: new Date(post.updatedAt), changeFrequency: 'monthly' as const, priority: 0.6 })),
  ]
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [{ getPayload }, { default: config }] = await Promise.all([import('payload'), import('@payload-config')])
  const payload = await getPayload({ config })
  const [pages, posts, products] = await Promise.all([
    payload.find({ collection: 'pages', depth: 0, limit: 1000, overrideAccess: false }),
    payload.find({ collection: 'posts', depth: 0, limit: 1000, overrideAccess: false }),
    payload.find({ collection: 'products', depth: 0, limit: 1000, overrideAccess: false }),
  ])
  return buildSitemap(process.env.NEXT_PUBLIC_SITE_URL!, { pages: pages.docs, posts: posts.docs, products: products.docs })
}
