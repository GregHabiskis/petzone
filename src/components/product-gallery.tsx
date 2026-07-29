'use client'

import { useState } from 'react'
import { FALLBACK_PRODUCT_IMAGE } from '@/lib/media-url'
import { StorefrontImage } from './storefront-image'

export type GalleryImage = {
  id: string
  url: string
  thumbnailURL?: string
  alt: string
  width?: number
  height?: number
}

export function ProductGallery({ images, productName }: { images: GalleryImage[]; productName: string }) {
  const gallery = images.length
    ? images
    : [{ id: 'fallback', url: FALLBACK_PRODUCT_IMAGE, alt: productName }]
  const [selectedID, setSelectedID] = useState(gallery[0]?.id)
  const selected = gallery.find((image) => image.id === selectedID) || gallery[0]

  return <div className="product-gallery"><div className="product-gallery-main"><StorefrontImage src={selected.url} alt={selected.alt || productName} fill sizes="(max-width:767px) 100vw,50vw" style={{ objectFit: 'contain' }} /></div>{gallery.length > 1 ? <div className="product-thumbnails" aria-label="Product images">{gallery.map((image, index) => <button key={image.id} type="button" aria-label={`Show image ${index + 1} of ${productName}`} aria-pressed={image.id === selected.id} onClick={() => setSelectedID(image.id)}><StorefrontImage src={image.thumbnailURL || image.url} alt="" width={72} height={72} /></button>)}</div> : null}</div>
}
