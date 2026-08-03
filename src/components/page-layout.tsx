import Image from 'next/image'
import Link from 'next/link'
import { Heart, PawPrint, ShieldCheck, Stethoscope, Truck } from 'lucide-react'
import type { Media } from '@/payload-types'
import type { Product } from '@/lib/commerce'
import { normalizeMediaURL } from '@/lib/media-url'
import { getStorefrontPosts, type StorefrontPostSummary } from '@/lib/storefront-content'
import { getStorefrontArchiveProducts, type StorefrontProductArchiveRequest } from '@/lib/storefront-products'
import { APPLICATION_SLOTS, type ApplicationSlot, validateCMSHref } from '@/blocks/page-blocks'
import { CMSRichText } from './cms-rich-text'
import { ProductCard } from './product-card'

type Action = { label?: string | null; href?: string | null; style?: 'primary' | 'secondary' | null }
type MediaValue = number | (Partial<Media> & { url?: string | null; alt?: string | null }) | null
type Hero = { eyebrow?: string | null; heading?: string | null; lead?: unknown; media?: MediaValue; imagePosition?: 'left' | 'right' | null; actions?: Action[] | null }
type LayoutBlock = {
  id?: string | null
  blockType: string
  eyebrow?: unknown
  heading?: unknown
  content?: unknown
  width?: unknown
  media?: unknown
  mediaPosition?: unknown
  actions?: unknown
  cards?: unknown
  source?: unknown
  products?: unknown
  posts?: unknown
  limit?: unknown
  tone?: unknown
  slot?: unknown
}
type SlotRegistry = Partial<Record<ApplicationSlot, React.ReactNode>>

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function mediaData(value: unknown) {
  if (!isRecord(value)) return undefined
  const url = normalizeMediaURL(typeof value.url === 'string' ? value.url : undefined)
  if (!url) return undefined
  return {
    url,
    alt: typeof value.alt === 'string' ? value.alt : '',
    width: typeof value.width === 'number' ? value.width : undefined,
    height: typeof value.height === 'number' ? value.height : undefined,
  }
}

function CTAList({ actions: value }: { actions?: unknown }) {
  const actions = (Array.isArray(value) ? value : []).flatMap((action): Array<Action & { label: string; href: string }> => {
    if (!isRecord(action) || typeof action.label !== 'string' || typeof action.href !== 'string' || validateCMSHref(action.href) !== true) return []
    return [{ label: action.label, href: action.href, style: action.style === 'secondary' ? 'secondary' : 'primary' }]
  })
  if (!actions.length) return null
  return <div className="hero-actions">{actions.map((action, index) => <Link key={`${action.href}-${index}`} className={action.style === 'secondary' ? 'secondary-button' : 'primary-button'} href={action.href}>{action.label}</Link>)}</div>
}

export function PageHero({ hero, fallbackTitle, legacyImage }: { hero?: Hero | null; fallbackTitle: string; legacyImage?: MediaValue }) {
  const image = mediaData(hero?.media) ?? mediaData(legacyImage)
  const heading = typeof hero?.heading === 'string' && hero.heading.trim() ? hero.heading : fallbackTitle
  const eyebrow = typeof hero?.eyebrow === 'string' && hero.eyebrow.trim() ? hero.eyebrow : undefined
  const hasCustomHero = Boolean(eyebrow || hero?.lead || image || (Array.isArray(hero?.actions) && hero.actions.length))
  if (!hasCustomHero) return <section className="page-hero"><div className="shell"><h1>{heading}</h1></div></section>
  return <section className="cms-hero"><div className={`shell cms-hero-grid media-${hero?.imagePosition || 'right'}`}><div className="cms-hero-copy">{eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}<h1>{heading}</h1><div className="hero-lead"><CMSRichText data={hero?.lead} /></div><CTAList actions={hero?.actions} /></div>{image ? <div className="cms-hero-media"><Image src={image.url} alt={image.alt} fill sizes="(max-width: 767px) 100vw, 50vw" /></div> : null}</div></section>
}

const iconMap = { heart: Heart, shield: ShieldCheck, delivery: Truck, vet: Stethoscope, paw: PawPrint }
const idOf = (value: unknown) => typeof value === 'object' && value && 'id' in value ? String(value.id) : String(value)

function BlockHeading({ block }: { block: LayoutBlock }) {
  const eyebrow = typeof block.eyebrow === 'string' || typeof block.eyebrow === 'number' ? String(block.eyebrow) : undefined
  const heading = typeof block.heading === 'string' || typeof block.heading === 'number' ? String(block.heading) : undefined
  return <div className="section-heading"><div>{eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}{heading ? <h2>{heading}</h2> : null}</div>{block.content ? <div className="cms-heading-copy"><CMSRichText data={block.content} /></div> : null}</div>
}

function selectProducts(block: LayoutBlock, products: Product[]) {
  const limit = Math.min(12, Math.max(1, Number(block.limit) || 4))
  if (block.source === 'manual') {
    return (Array.isArray(block.products) ? block.products.map(idOf).flatMap((id) => products.filter((product) => product.id === id)) : []).slice(0, limit)
  }
  if (block.source === 'offers') {
    return products.filter((product) => product.compareAtPrice && product.compareAtPrice > product.price).slice(0, limit)
  }
  if (block.source === 'featured') {
    const featured = products
      .filter((product) => product.featured)
      .sort((a, b) => (a.featuredOrder ?? Number.MAX_SAFE_INTEGER) - (b.featuredOrder ?? Number.MAX_SAFE_INTEGER))
    // Fall back to the first catalog page so homepage never renders an empty featured grid.
    return (featured.length ? featured : products).slice(0, limit)
  }
  return products.slice(0, limit)
}

function selectPosts(block: LayoutBlock, posts: StorefrontPostSummary[]) {
  const limit = Math.min(12, Math.max(1, Number(block.limit) || 3))
  if (block.source !== 'manual') return posts.slice(0, limit)
  const ids = Array.isArray(block.posts) ? block.posts.map(idOf) : []
  return ids.flatMap((id) => posts.filter((post) => String(post.id) === id)).slice(0, limit)
}

function archiveRequests(blocks: LayoutBlock[]): StorefrontProductArchiveRequest[] {
  return blocks
    .filter((block) => block.blockType === 'productArchive')
    .map((block) => ({
      source: block.source === 'offers' || block.source === 'latest' || block.source === 'manual' ? block.source : 'featured',
      productIDs: block.source === 'manual' && Array.isArray(block.products) ? block.products.map(idOf) : undefined,
      limit: Math.min(12, Math.max(1, Number(block.limit) || 4)),
    }))
}

function isLayoutBlock(value: unknown): value is LayoutBlock {
  return isRecord(value) && typeof value.blockType === 'string'
}

type FeatureCard = { id?: string; icon?: keyof typeof iconMap; title: string; content?: unknown; href?: string }

function isFeatureCard(value: unknown): value is FeatureCard {
  return isRecord(value) && typeof value.title === 'string'
}

export async function PageLayout({ blocks = [], applicationSlots = {}, products, posts }: { blocks?: LayoutBlock[] | null; applicationSlots?: SlotRegistry; products?: Product[]; posts?: StorefrontPostSummary[] }) {
  const layout = Array.isArray(blocks) ? blocks.filter(isLayoutBlock) : []
  const needsProducts = layout.some((block) => block.blockType === 'productArchive')
  const needsPosts = layout.some((block) => block.blockType === 'postArchive')
  const requests = archiveRequests(layout)
  const [availableProducts, availablePosts] = await Promise.all([
    products ?? (needsProducts ? getStorefrontArchiveProducts(requests) : Promise.resolve([])),
    posts ?? (needsPosts ? getStorefrontPosts(12) : Promise.resolve([])),
  ])

  return <>{layout.map((block, index) => {
    const key = block.id || `${block.blockType}-${index}`
    if (block.blockType === 'richText') return <section className={`section shell cms-rich-text ${block.width === 'wide' ? 'is-wide' : ''}`} key={key}><CMSRichText data={block.content} /></section>
     if (block.blockType === 'mediaText') {
       const media = mediaData(block.media)
       return <section className="section shell" key={key}><div className={`cms-media-text media-${block.mediaPosition === 'right' ? 'right' : 'left'}`}>{media ? <div className="cms-media"><Image src={media.url} alt={media.alt} fill sizes="(max-width: 767px) 100vw, 50vw" /></div> : null}<div className="cms-block-copy"><BlockHeading block={block} /><CTAList actions={block.actions} /></div></div></section>
     }
     if (block.blockType === 'cta') return <section className="section shell" key={key}><div className="cms-cta"><BlockHeading block={block} /><CTAList actions={block.actions} /></div></section>
     if (block.blockType === 'featureCards') {
       return <section className="section shell" key={key}><BlockHeading block={block} /><div className="cms-feature-grid">{(Array.isArray(block.cards) ? block.cards.filter(isFeatureCard) : []).slice(0, 6).map((typed, cardIndex) => {
         const Icon = iconMap[typed.icon || 'paw'] || PawPrint
        const cardBody = <><Icon aria-hidden="true" /><h3>{typed.title}</h3><CMSRichText data={typed.content} /></>
        return typed.href && validateCMSHref(typed.href) === true ? <Link className="cms-feature-card" href={typed.href} key={typed.id || cardIndex}>{cardBody}</Link> : <article className="cms-feature-card" key={typed.id || cardIndex}>{cardBody}</article>
       })}</div></section>
    }
    if (block.blockType === 'productArchive') return <section className="section shell" key={key}><BlockHeading block={block} /><div className="product-grid">{selectProducts(block, availableProducts).map((product) => <ProductCard product={product} key={product.id} />)}</div></section>
     if (block.blockType === 'postArchive') return <section className="section shell" key={key}><BlockHeading block={block} /><div className="blog-grid">{selectPosts(block, availablePosts).map((post) => <article className="blog-card" key={post.id}><p className="eyebrow">{post.category}</p><h2 lang="bn">{post.title}</h2>{post.excerpt ? <p className="blog-card-excerpt" lang="bn">{post.excerpt}</p> : null}<Link href={`/blog/${post.slug}`}>বিস্তারিত পড়ুন →</Link></article>)}</div></section>
    if (block.blockType === 'notice') return <section className="shell" key={key}><aside className={`cms-notice tone-${String(block.tone || 'information')}`}><CMSRichText data={block.content} /></aside></section>
    if (block.blockType === 'applicationSlot' && APPLICATION_SLOTS.includes(block.slot as ApplicationSlot)) return <div className="cms-application-slot" key={key}>{applicationSlots[block.slot as ApplicationSlot] ?? null}</div>
    return null
  })}</>
}
