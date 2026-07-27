import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { getStorefrontPage } = vi.hoisted(() => ({ getStorefrontPage: vi.fn() }))
vi.mock('@/lib/storefront-content', () => ({ getStorefrontPage }))
vi.mock('./cms-rich-text', () => ({ CMSRichText: ({ data, lang }: { data: { label: string }; lang?: string }) => <div lang={lang}>{data.label}</div> }))
vi.mock('./page-layout', () => ({
  PageHero: ({ fallbackTitle }: { fallbackTitle: string }) => <header>{fallbackTitle}</header>,
  PageLayout: ({ blocks, applicationSlots, products, posts }: { blocks: { blockType: string; slot?: string }[]; applicationSlots?: Record<string, React.ReactNode>; products?: unknown[]; posts?: unknown[] }) => <div data-products={products?.length} data-posts={posts?.length}>{blocks.map((block, index) => <div key={index}>{block.slot ? applicationSlots?.[block.slot] : block.blockType}</div>)}</div>,
}))

import { CMSPage } from './cms-page'

describe('CMSPage', () => {
  afterEach(cleanup)

  it('keeps legacy rich text while rendering the new layout', async () => {
    getStorefrontPage.mockResolvedValue({ title: 'About Pet Zone', content: { label: 'Legacy English' }, layout: [{ blockType: 'notice' }] })
    render(await CMSPage({ slug: 'about', eyebrow: 'ABOUT' }))
    expect(screen.getByText('About Pet Zone')).toBeInTheDocument()
    expect(screen.getByText('Legacy English')).toBeInTheDocument()
    expect(screen.getByText('notice')).toBeInTheDocument()
  })

  it('mounts a required application slot when the CMS page is missing', async () => {
    getStorefrontPage.mockResolvedValue(undefined)
    render(await CMSPage({ slug: 'checkout', eyebrow: 'CHECKOUT', fallbackTitle: 'Checkout', requiredSlot: 'checkout', applicationSlots: { checkout: <div>Secure checkout</div> } }))
    expect(screen.getByRole('banner')).toHaveTextContent('Checkout')
    expect(screen.getByText('Secure checkout')).toBeInTheDocument()
  })

  it('does not duplicate a required slot and passes archive data through', async () => {
    getStorefrontPage.mockResolvedValue({ title: 'Shop', layout: [{ blockType: 'applicationSlot', slot: 'shopCatalog' }] })
    const products = [{ id: 'product' }] as never[]
    const posts = [{ id: 1 }] as never[]
    const { container } = render(await CMSPage({ slug: 'shop', eyebrow: 'SHOP', requiredSlot: 'shopCatalog', applicationSlots: { shopCatalog: <div>Catalog</div> }, products, posts }))
    expect(screen.getAllByText('Catalog')).toHaveLength(1)
    expect(container.querySelector('[data-products]')).toHaveAttribute('data-products', '1')
    expect(container.querySelector('[data-posts]')).toHaveAttribute('data-posts', '1')
  })
})
