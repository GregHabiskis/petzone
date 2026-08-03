'use client'

import Link from 'next/link'
import { Heart, ShoppingBag } from 'lucide-react'
import { formatBDT, productPriceRange, type Product } from '@/lib/commerce'
import { StorefrontImage } from './storefront-image'
import { useStore } from './store-provider'

export function ProductCard({ product }: { product: Product }) {
  const { addToCart } = useStore()
  const range = productPriceRange(product)
  const priceLabel = range && range.min !== range.max
    ? `${formatBDT(range.min)} – ${formatBDT(range.max)}`
    : formatBDT(product.price)
  return <article className="product-card" data-od-id={`product-card-${product.id}`}>
    <div className="product-image"><StorefrontImage src={product.image} alt={product.name} fill sizes="(max-width: 767px) 50vw, 25vw" />{product.badge && <span className="badge">{product.badge}</span>}<button className="wish" aria-label={`Save ${product.name}`}><Heart /></button></div>
    <div className="product-body"><p className="product-brand">{product.brand}</p>    <h3><Link href={`/product/${product.slug}`}>{product.name}</Link></h3><div className="price-row"><strong>{priceLabel}</strong>{product.compareAtPrice && <del>{formatBDT(product.compareAtPrice)}</del>}</div><p className={product.inStock ? 'stock' : 'out'}>{product.inStock ? 'In stock · ships in 1–2 days' : 'Out of stock'}</p><div className="card-actions">{product.variants?.length ? <Link className="commerce-button" href={`/product/${product.slug}`}><ShoppingBag />Choose options</Link> : <button className="commerce-button" disabled={!product.inStock} onClick={() => addToCart(product)}><ShoppingBag />Add to cart</button>}</div></div>
  </article>
}
