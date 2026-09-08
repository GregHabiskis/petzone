import { notFound } from 'next/navigation'
import type { ApplicationSlot } from '@/blocks/page-blocks'
import type { Page } from '@/payload-types'
import type { Product } from '@/lib/commerce'
import type { StorefrontPostSummary } from '@/lib/storefront-content'
import { CMSRichText } from './cms-rich-text'
import { PageHero, PageLayout } from './page-layout'
import { getStorefrontPage } from '@/lib/storefront-content'

type CMSPageProps = {
  slug: string
  eyebrow: string
  applicationSlots?: Partial<Record<ApplicationSlot, React.ReactNode>>
  products?: Product[]
  posts?: StorefrontPostSummary[]
  requiredSlot?: ApplicationSlot
  fallbackTitle?: string
  lang?: string
  page?: Page | null
  hideHero?: boolean
}

export async function CMSPage({ slug, eyebrow, applicationSlots = {}, products, posts, requiredSlot, fallbackTitle, lang, page: pageOverride, hideHero }: CMSPageProps) {
  const page = pageOverride === undefined ? await getStorefrontPage(slug) : pageOverride
  if (!page && !fallbackTitle) notFound()
  const layout = page?.layout ?? []
  const hasRequiredSlot = requiredSlot
    ? layout.some((block) => block.blockType === 'applicationSlot' && block.slot === requiredSlot)
    : true
  const blocks = requiredSlot && !hasRequiredSlot
    ? [...layout, { blockType: 'applicationSlot' as const, slot: requiredSlot }]
    : layout

  return (
    <div className={`cms-page${slug === 'vet-care' ? ' cms-page-vet-care' : ''}`} lang={lang}>
      {hideHero ? null : <PageHero hero={{ ...page?.hero, eyebrow: page?.hero?.eyebrow || eyebrow }} fallbackTitle={typeof page?.title === 'string' ? page.title : fallbackTitle || slug} legacyImage={page?.heroImage} />}
      {page?.content ? <section className="section shell"><article className="content-copy"><CMSRichText data={page.content} lang={lang} /></article></section> : null}
      <PageLayout blocks={blocks} applicationSlots={applicationSlots} products={products} posts={posts} />
    </div>
  )
}
