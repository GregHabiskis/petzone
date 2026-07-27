import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/image', () => ({ default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} /> }))
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }))

import { Footer } from './footer'

describe('Footer', () => {
  it('renders structured English settings and drops unsafe links', () => {
    render(<Footer settings={{
      tagline: 'Care made simple.',
      copyright: 'Pet Zone Ltd.',
      columns: [{
        heading: 'Help',
        links: [
          { label: 'Contact', url: '/about' },
          { label: 'External help', url: 'https://example.com/help' },
          { label: 'Unsafe', url: 'javascript:alert(1)' },
        ],
      }],
    }} />)

    const footer = screen.getByRole('contentinfo')
    expect(within(footer).getByText('Care made simple.')).toBeInTheDocument()
    expect(within(footer).getByText('Pet Zone Ltd.')).toBeInTheDocument()
    expect(within(footer).getByRole('link', { name: 'Contact' })).toHaveAttribute('href', '/about')
    expect(within(footer).getByRole('link', { name: 'External help' })).toHaveAttribute('href', 'https://example.com/help')
    expect(within(footer).queryByText('Unsafe')).not.toBeInTheDocument()
  })
})
