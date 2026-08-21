import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Footer } from './footer'

describe('Footer', () => {
  afterEach(() => cleanup())

  it('renders shop locations exactly as requested', () => {
    const { container } = render(<Footer />)
    expect(container.textContent).toContain('Shop Location 01: Shop 11, Moylapota Moshjid Market, Khulna 9100')
    expect(container.textContent).toContain('Shop Location 02: 233 Model School Road, Gopalganj 8100')
  })

  it('keeps contact details', () => {
    const { container } = render(<Footer phone="+880 1787-101001" email="order@petzone.com.bd" />)
    expect(container.textContent).toContain('order@petzone.com.bd')
    expect(container.textContent).toContain('+880 1787-101001')
  })

  it('places shop locations under contact block', () => {
    const { container } = render(<Footer />)
    const locations = container.querySelector('.footer-locations')
    expect(locations).toBeInTheDocument()
    expect(locations?.textContent).toContain('Shop Location 01')
    expect(locations?.textContent).toContain('Shop Location 02')
  })
})
