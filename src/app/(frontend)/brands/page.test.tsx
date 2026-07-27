import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { brands } from '@/lib/brands'

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} data-next-link="true" {...props}>{children}</a>,
}))
vi.mock('@/lib/storefront-products', () => ({ getStorefrontBrands: async () => brands }))
vi.mock('@/components/cms-page', () => ({ CMSPage: ({ applicationSlots }: { applicationSlots: { brandDirectory: React.ReactNode } }) => applicationSlots.brandDirectory }))

import BrandsPage from './page'

describe('BrandsPage', () => {
  it('uses client-side links with encoded brand filter destinations', async () => {
    render(await BrandsPage())

    expect(screen.getByRole('link', { name: 'Reflex Plus' })).toHaveAttribute('href', '/shop?brand=Reflex%20Plus')
    expect(screen.getAllByRole('link')).toHaveLength(108)
    expect(screen.getAllByRole('link').every((link) => link.dataset.nextLink === 'true')).toBe(true)
  })
})
