import Link from 'next/link'
import { CMSPage } from '@/components/cms-page'
import { pageMetadata } from '@/lib/metadata'
import { getStorefrontPosts } from '@/lib/storefront-content'

export function generateMetadata() {
  return pageMetadata('blog', { title: 'পোষা প্রাণীর যত্ন ব্লগ', description: 'পোষা প্রাণীর স্বাস্থ্য, পুষ্টি ও নিরাপত্তা বিষয়ে বাংলা গাইড।' })
}
export const dynamic = 'force-dynamic'

export default async function BlogPage() {
  const posts = await getStorefrontPosts()
  const archive = <section className="section shell" lang="bn"><div className="blog-grid">{posts.map((post) => <article className="blog-card" key={post.id}><p className="eyebrow">{post.category}</p><h2>{post.title}</h2>{post.excerpt ? <p className="blog-card-excerpt">{post.excerpt}</p> : null}<Link href={`/blog/${post.slug}`}>বিস্তারিত পড়ুন →</Link></article>)}</div></section>
  return <CMSPage slug="blog" eyebrow="কেয়ার গাইড" fallbackTitle="পোষা প্রাণীর যত্ন" lang="bn" posts={posts} requiredSlot="blogArchive" applicationSlots={{ blogArchive: archive }} />
}
