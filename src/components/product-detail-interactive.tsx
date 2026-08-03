'use client'

import { useState } from 'react'
import { formatBDT, productPriceRange, type Product, type ProductVariant } from '@/lib/commerce'
import { ProductGallery, type GalleryImage } from './product-gallery'
import { ProductPurchaseAction } from './product-purchase-action'

export function ProductDetailInteractive({ product, images }: { product: Product; images: GalleryImage[] }) {
  const [variant, setVariant] = useState<ProductVariant>()
  const range = productPriceRange(product)
  const priceLabel = range && range.min !== range.max
    ? `${formatBDT(range.min)} – ${formatBDT(range.max)}`
    : formatBDT(product.price)

  return <div className="vet-feature product-detail-image">
    <ProductGallery key={variant?.id || 'base'} images={images} productName={product.name} variantImage={variant?.image} />
    <div className="vet-copy">
      <p className="eyebrow">{product.brand}</p>
      <h1>{product.name}</h1>
      <h2>{priceLabel}</h2>
      <p>SKU: {product.sku}</p>
      <p className={product.inStock ? 'stock' : 'out'}>{product.inStock ? 'In stock · usually ships in 1–2 days' : 'Out of stock'}</p>
      {product.compareAtPrice ? <p className="compare-price"><del>{formatBDT(product.compareAtPrice)}</del></p> : null}
      {product.shortDescription ? <p>{product.shortDescription}</p> : null}
      <ProductPurchaseAction product={product} onVariantChange={setVariant} />
      <p><a href="https://wa.me/88001787101001">Need help choosing? Chat with Pet Zone.</a></p>
    </div>
  </div>
}
