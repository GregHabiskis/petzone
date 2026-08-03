import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('./cms-rich-text', () => ({ CMSRichText: ({ data, lang }: { data: { label?: string }; lang?: string }) => <div lang={lang}>{data.label}</div> }))
vi.mock('./product-card', () => ({ ProductCard: ({ product }: { product: { name: string } }) => <article>{product.name}</article> }))

import { PageHero, PageLayout } from './page-layout'

const richText = (label: string) => ({ label })

describe('Page layout rendering', () => {
  it('renders hero copy, safe CTAs, and media without translation output', () => {
    render(<PageHero
      hero={{ eyebrow: 'CARE', heading: 'Healthy pets', lead: richText('English lead'), media: { url: '/hero.jpg', alt: 'Cat and dog' }, actions: [{ label: 'Shop now', href: '/shop', style: 'primary' }] }}
      fallbackTitle="Pet care"
    />)
    expect(screen.getByRole('heading', { name: 'Healthy pets' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Cat and dog' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Shop now' })).toHaveAttribute('href', '/shop')
  })

  it('renders editorial blocks and fail-closes unknown application slots', async () => {
    const layout = [
      { id: 'rich', blockType: 'richText', content: richText('Rich copy'), width: 'narrow' },
      { id: 'media', blockType: 'mediaText', heading: 'Clinic', content: richText('Clinic copy'), media: { url: '/clinic.jpg', alt: 'Clinic' }, mediaPosition: 'left', actions: [] },
      { id: 'cta', blockType: 'cta', heading: 'Need help?', content: richText('Call us'), actions: [{ label: 'Contact', href: '/about', style: 'primary' }] },
      { id: 'features', blockType: 'featureCards', heading: 'Why Pet Zone', cards: [{ id: 'one', icon: 'heart', title: 'Care', content: richText('Feature copy') }] },
      { id: 'notice', blockType: 'notice', tone: 'care', content: richText('Important notice') },
      { id: 'slot', blockType: 'applicationSlot', slot: 'shopCatalog' },
      { id: 'unknown-slot', blockType: 'applicationSlot', slot: 'notAllowed' },
    ]
    const view = await PageLayout({ blocks: layout, applicationSlots: { shopCatalog: <div>Live catalog</div> } })
    render(view)
    expect(screen.getByText('Rich copy')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Clinic' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Contact' })).toHaveAttribute('href', '/about')
    expect(screen.getByText('Feature copy')).toBeInTheDocument()
    expect(screen.getByText('Important notice')).toBeInTheDocument()
    expect(screen.getByText('Live catalog')).toBeInTheDocument()
    expect(screen.queryByText('notAllowed')).not.toBeInTheDocument()
  })

  it('renders capped product and post archives', async () => {
    const products = [
      { id: '1', name: 'Featured food', featured: true, featuredOrder: 1, compareAtPrice: 600, price: 500 },
      { id: '2', name: 'Regular food', featured: false, price: 300 },
    ]
    const posts = [
      { id: 1, slug: 'care-one', title: 'যত্ন এক', excerpt: 'প্রথম লেখা' },
      { id: 2, slug: 'care-two', title: 'যত্ন দুই' },
    ]
    const view = await PageLayout({
      blocks: [
        { id: 'products', blockType: 'productArchive', heading: 'Featured', source: 'featured', limit: 1 },
        { id: 'posts', blockType: 'postArchive', heading: 'Guides', source: 'latest', limit: 1 },
      ],
      products: products as never,
      posts: posts as never,
    })
    render(view)
    expect(screen.getByText('Featured food')).toBeInTheDocument()
    expect(screen.queryByText('Regular food')).not.toBeInTheDocument()
    expect(screen.getByText('যত্ন এক')).toBeInTheDocument()
    expect(screen.queryByText('যত্ন দুই')).not.toBeInTheDocument()
  })

  it('falls back to catalog products when no featured flags are set', async () => {
    const products = [
      { id: '1', name: 'Catalog one', featured: false, price: 300 },
      { id: '2', name: 'Catalog two', featured: false, price: 400 },
    ]
    const view = await PageLayout({
      blocks: [{ id: 'products', blockType: 'productArchive', heading: 'Featured', source: 'featured', limit: 1 }],
      products: products as never,
      posts: [],
    })
    render(view)
    expect(screen.getByText('Catalog one')).toBeInTheDocument()
    expect(screen.queryByText('Catalog two')).not.toBeInTheDocument()
  })

  it('ignores malformed editorial actions and feature cards without crashing', async () => {
    const view = await PageLayout({
      blocks: [
        { id: 'cta', blockType: 'cta', heading: 'Contact', actions: { label: 'broken' } },
        { id: 'features', blockType: 'featureCards', heading: 'Care', cards: [null, { title: 'Safe care', content: richText('Safe copy') }] },
      ] as never,
    })
    render(view)
    expect(screen.getByText('Safe care')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'broken' })).not.toBeInTheDocument()
  })
})
