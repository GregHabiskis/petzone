'use client'

import { useEffect, useState } from 'react'
import { CustomSelect } from './custom-select'
import { formatBDT, productOptionGroups, type Product, type ProductVariant } from '@/lib/commerce'
import { useStore } from './store-provider'

function matchesSelection(variant: ProductVariant, groups: string[], selection: Record<string, string>): boolean {
  return groups.every((group) => {
    const selected = selection[group]
    if (!selected) return false
    if (!variant.options?.[group] && group === 'Option') return variant.name === selected
    return variant.options?.[group] === selected
  })
}

export function ProductPurchaseAction({ product, onVariantChange }: { product: Product; onVariantChange?: (variant?: ProductVariant) => void }) {
  const { addToCart } = useStore()
  const groups = productOptionGroups(product)
  const groupNames = Object.keys(groups)
  const [selection, setSelection] = useState<Record<string, string>>({})
  const variant = product.variants?.find((item) => matchesSelection(item, groupNames, selection))
  useEffect(() => onVariantChange?.(variant), [onVariantChange, variant])

  return <div className="card-actions">
    {product.variants?.length ? <fieldset className="product-options"><legend>Choose options</legend>{groupNames.map((group, index) => {
      const placeholder = `Choose ${group}`
      const id = `product-option-${index}`
      return <div className="field" key={group}><label htmlFor={id}>{group}</label><CustomSelect id={id} label={`${group} option`} value={selection[group] || placeholder} options={[placeholder, ...groups[group]]} onChange={(value) => setSelection((current) => value === placeholder ? Object.fromEntries(Object.entries(current).filter(([name]) => name !== group)) : { ...current, [group]: value })} /></div>
    })}{variant ? <p>{formatBDT(variant.price)} · {variant.inStock ? `${variant.stock} in stock` : 'Out of stock'}</p> : <p>Select every option to continue.</p>}</fieldset> : null}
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
