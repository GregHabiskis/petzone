import { CMSPage } from '@/components/cms-page'
import { pageMetadata } from '@/lib/metadata'
import { getStorefrontPosts } from '@/lib/storefront-content'

export const dynamic = 'force-dynamic'

export function generateMetadata() {
  return pageMetadata('home', { title: 'Pet Zone - Pet Food, Accessories & Care in Bangladesh', canonical: '/' })
}

export default async function Home() {
  const posts = await getStorefrontPosts()
  return <CMSPage slug="home" eyebrow="PET ZONE" fallbackTitle="Pet Zone" posts={posts} />
}
