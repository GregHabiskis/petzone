import { BlogPreviewCard } from '@/components/blog-preview-card'
import { CMSPage } from '@/components/cms-page'
import { pageMetadata } from '@/lib/metadata'
import { getStorefrontPosts } from '@/lib/storefront-content'

export function generateMetadata() {
  return pageMetadata('blog', { title: 'পোষা প্রাণীর যত্ন ব্লগ', description: 'পোষা প্রাণীর স্বাস্থ্য, পুষ্টি ও নিরাপত্তা বিষয়ে বাংলা গাইড।' })
}
export const dynamic = 'force-dynamic'

export default async function BlogPage() {
  const posts = await getStorefrontPosts()
  const archive = <section className="section shell" lang="bn"><div className="blog-grid">{posts.map((post) => <BlogPreviewCard post={post} key={post.id} />)}</div></section>
  return <CMSPage slug="blog" eyebrow="কেয়ার গাইড" hideHero fallbackTitle="পোষা প্রাণীর যত্ন" lang="bn" posts={posts} requiredSlot="blogArchive" applicationSlots={{ blogArchive: archive }} />
}
