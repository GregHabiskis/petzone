'use client'

import { useState } from 'react'
import { CustomSelect } from './custom-select'
import { formatBDT, type Product } from '@/lib/commerce'
import { useStore } from './store-provider'

export function ProductPurchaseAction({ product }: { product: Product }) {
  const { addToCart } = useStore()
  const [variantID, setVariantID] = useState('')
  const variant = product.variants?.find((item) => item.id === variantID)
  const options = product.variants?.map((item) => `${item.name} · ${item.sku}`) ?? []
  const selectedLabel = variant ? `${variant.name} · ${variant.sku}` : 'Choose an option'
  return <div className="card-actions">
    {product.variants?.length ? <div className="field"><label htmlFor="product-variant">Option</label><CustomSelect id="product-variant" label="Product option" value={selectedLabel} options={['Choose an option', ...options]} onChange={(label) => setVariantID(product.variants?.find((item) => `${item.name} · ${item.sku}` === label)?.id || '')} />{variant ? <p>{formatBDT(variant.price)} · {variant.inStock ? `${variant.stock} in stock` : 'Out of stock'}</p> : null}</div> : null}
    <button
      type="button"
      className="primary-button"
      disabled={!product.inStock || Boolean(product.variants?.length && !variant?.inStock)}
      onClick={() => variant ? addToCart(product, variant) : addToCart(product)}
    >
      {!product.inStock || (variant && !variant.inStock) ? 'Out of stock' : product.variants?.length && !variant ? 'Choose an option' : 'Add to cart'}
    </button>
  </div>
}
