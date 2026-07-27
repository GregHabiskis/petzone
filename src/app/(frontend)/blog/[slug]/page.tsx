import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { CMSRichText } from '@/components/cms-rich-text'
import { getStorefrontPost } from '@/lib/storefront-content'
import { contentMetadata } from '@/lib/metadata'
import { getStorefrontSettings } from '@/lib/storefront-settings'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const [post, settings] = await Promise.all([getStorefrontPost(slug), getStorefrontSettings()])
  return post ? contentMetadata(post, { canonical: `/blog/${post.slug}`, type: 'article', defaults: settings }) : {}
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const post = await getStorefrontPost(slug)
  if (!post) notFound()
  return <><section className="page-hero"><div className="shell"><p className="eyebrow">PET CARE · {post.publishedAt?.slice(0, 10)}</p><h1 lang="bn">{post.title}</h1></div></section><section className="section shell"><article className="content-copy">{post.excerpt ? <p className="hero-lead" lang="bn">{post.excerpt}</p> : null}<CMSRichText data={post.content} lang="bn" /><aside className="form-card"><h2>Health information note</h2><p>This guide supports everyday care and is not a diagnosis. If your pet is unwell, contact a qualified veterinarian.</p><a className="primary-button" href="/vet-care">Request a vet appointment</a></aside></article></section></>
}
