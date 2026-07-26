import type { MetadataRoute } from 'next'
import { blogPosts } from '@/lib/blog-data'
import { getStorefrontProducts } from '@/lib/storefront-products'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_SITE_URL!
  const products = await getStorefrontProducts()
  const pages = ['', '/shop', '/brands', '/offer-zone', '/vet-care', '/blog', '/track-order', '/about', '/return-and-refund-policy', '/terms-and-conditions', '/privacy-policy']
  return [
    ...pages.map((url) => ({ url: `${base}${url}`, lastModified: new Date(), changeFrequency: url === '' ? 'daily' as const : 'weekly' as const, priority: url === '' ? 1 : 0.8 })),
    ...products.map((product) => ({ url: `${base}/product/${product.slug}`, lastModified: new Date(), changeFrequency: 'weekly' as const, priority: 0.7 })),
    ...blogPosts.map((post) => ({ url: `${base}/blog/${post.slug}`, lastModified: new Date(post.publishedAt), changeFrequency: 'monthly' as const, priority: 0.6 })),
  ]
}
