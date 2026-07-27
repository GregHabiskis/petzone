import { CMSPage } from '@/components/cms-page'
import { pageMetadata } from '@/lib/metadata'
import { getStorefrontPosts } from '@/lib/storefront-content'
import { getStorefrontProducts } from '@/lib/storefront-products'

export const dynamic = 'force-dynamic'

export function generateMetadata() {
  return pageMetadata('home', { title: 'Pet Zone - Pet Food, Accessories & Care in Bangladesh', canonical: '/' })
}

export default async function Home() {
  const [products, posts] = await Promise.all([getStorefrontProducts(), getStorefrontPosts()])
  return <CMSPage slug="home" eyebrow="PET ZONE" fallbackTitle="Pet Zone" products={products} posts={posts} />
}
