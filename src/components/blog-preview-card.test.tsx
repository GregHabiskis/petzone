import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/link', () => ({ default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} {...props}>{children}</a> }))

import { BlogPreviewCard } from './blog-preview-card'

const post = {
  id: 1,
  slug: 'care-one',
  title: 'যত্ন এক',
  excerpt: 'প্রথম লেখা',
  category: 'স্বাস্থ্য',
} as never

describe('BlogPreviewCard', () => {
  it('uses the post URL for the title, excerpt, and detail links', () => {
    const { container } = render(<BlogPreviewCard post={post} />)
    const links = screen.getAllByRole('link')

    expect(links).toHaveLength(3)
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/blog/care-one',
      '/blog/care-one',
      '/blog/care-one',
    ])
    expect(container.querySelector('a a')).toBeNull()
  })
})
