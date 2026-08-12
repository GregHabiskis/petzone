import Link from 'next/link'
import type { StorefrontPostSummary } from '@/lib/storefront-content'

export function BlogPreviewCard({ post }: { post: StorefrontPostSummary }) {
  const postHref = `/blog/${post.slug}`

  return <article className="blog-card">
    <p className="eyebrow">{post.category}</p>
    <h2 lang="bn"><Link href={postHref}>{post.title}</Link></h2>
    {post.excerpt ? <p className="blog-card-excerpt" lang="bn"><Link href={postHref}>{post.excerpt}</Link></p> : null}
    <Link href={postHref}>বিস্তারিত পড়ুন →</Link>
  </article>
}
