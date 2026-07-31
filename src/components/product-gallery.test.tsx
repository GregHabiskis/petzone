import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/image', () => ({
  default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} />,
}))

import { ProductGallery, type GalleryImage } from './product-gallery'

const base: GalleryImage = { id: 'base', url: '/media/base.jpg', alt: 'Base image' }
const variant: GalleryImage = { id: 'variant', url: '/media/variant.jpg', alt: 'Variant image' }

describe('ProductGallery', () => {
  it('adds and selects the image associated with the selected variant', () => {
    render(<ProductGallery images={[base]} productName="Cat Food" variantImage={variant} />)

    expect(screen.getByRole('button', { name: 'Show image 2 of Cat Food' })).toHaveAttribute('aria-pressed', 'true')
  })
})
