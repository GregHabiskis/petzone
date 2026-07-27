import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_SITE_URL!
  return {
    rules: [{
      userAgent: '*',
      allow: '/',
      disallow: ['/admin/', '/api/', '/account', '/cart', '/checkout', '/orders', '/register', '/track-order'],
    }],
    sitemap: `${base}/sitemap.xml`,
  }
}
