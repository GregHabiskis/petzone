import { CMSPage } from '@/components/cms-page'
import { pageMetadata } from '@/lib/metadata'
import { getStorefrontPage, getStorefrontPosts } from '@/lib/storefront-content'

export const dynamic = 'force-dynamic'

export function generateMetadata() {
  return pageMetadata('home', { title: 'Pet Zone - Pet Food, Accessories & Care in Bangladesh', canonical: '/' })
}

export default async function Home() {
  const [page, posts] = await Promise.all([getStorefrontPage('home'), getStorefrontPosts(12)])
  return <CMSPage slug="home" eyebrow="PET ZONE" fallbackTitle="Pet Zone" page={page ?? null} posts={posts} />
}
