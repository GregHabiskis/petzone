'use client'

import Image from 'next/image'
import { useState } from 'react'

export type GalleryImage = {
  id: string
  url: string
  thumbnailURL?: string
  alt: string
  width?: number
  height?: number
}

export function ProductGallery({ images, productName }: { images: GalleryImage[]; productName: string }) {
  const [selectedID, setSelectedID] = useState(images[0]?.id)
  const selected = images.find((image) => image.id === selectedID) || images[0]
  if (!selected) return null

  return <div className="product-gallery"><div className="product-gallery-main"><Image src={selected.url} alt={selected.alt || productName} fill sizes="(max-width:767px) 100vw,50vw" style={{ objectFit: 'contain' }} /></div>{images.length > 1 ? <div className="product-thumbnails" aria-label="Product images">{images.map((image, index) => <button key={image.id} type="button" aria-label={`Show image ${index + 1} of ${productName}`} aria-pressed={image.id === selected.id} onClick={() => setSelectedID(image.id)}><Image src={image.thumbnailURL || image.url} alt="" width={72} height={72} /></button>)}</div> : null}</div>
}
