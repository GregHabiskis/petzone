import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  ...(process.env.NODE_ENV === 'production'
    ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }]
    : []),
]

const nextConfig: NextConfig = {
  // Hostinger runs the standalone build output.
  output: 'standalone',
  images: {
    formats: ['image/avif', 'image/webp'],
    // Payload S3 media URLs are same-origin `/api/media/file/…?prefix=media`.
    // Next 16 rejects local query strings unless localPatterns allows them.
    localPatterns: [
      { pathname: '/api/media/**' },
      { pathname: '/api/popup-media/**' },
      { pathname: '/media/**' },
    ],
    remotePatterns: [
      { protocol: 'https', hostname: 'petzone.com.bd' },
      { protocol: 'https', hostname: 'www.petzone.com.bd' },
      { protocol: 'https', hostname: '*.supabase.co' },
      { protocol: 'http', hostname: 'localhost' },
      { protocol: 'http', hostname: '127.0.0.1' },
    ],
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
  async redirects() {
    return [
      { source: '/favicon.ico', destination: '/icon.png', permanent: true },
      { source: '/brand/:slug', destination: '/brands/:slug', permanent: true },
      { source: '/product-category/brands/:slug', destination: '/brands/:slug', permanent: true },
      { source: '/book-an-appointment', destination: '/vet-care', permanent: true },
      { source: '/booking', destination: '/vet-care', permanent: true },
      { source: '/my-account', destination: '/account', permanent: true },
    ]
  },
}

export default withPayload(nextConfig)
