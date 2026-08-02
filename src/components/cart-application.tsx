'use client'

import Link from 'next/link'
import { Minus, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ProductCard } from '@/components/product-card'
import { StorefrontImage } from '@/components/storefront-image'
import { useStore } from '@/components/store-provider'
import { cartItemPrice, cartLineKey, cartTotal, formatBDT, productVariantLabel, recommendCartProducts, type Product } from '@/lib/commerce'

export function CartApplication() {
  const { cart, updateQuantity } = useStore()
  const [candidateProducts, setCandidateProducts] = useState<Product[]>([])
  const recommendationSignature = [...new Set(cart.map((item) => item.product.id))].join('|')

  useEffect(() => {
    const recommendationIDs = recommendationSignature ? recommendationSignature.split('|') : []
    if (!recommendationIDs.length) return
    const controller = new AbortController()
    const params = new URLSearchParams()
    recommendationIDs.forEach((id) => params.append('id', id))
    fetch(`/api/store/recommendations?${params.toString()}`, { credentials: 'omit', signal: controller.signal })
      .then(async (response) => response.ok ? response.json() as Promise<{ products?: Product[] }> : { products: [] })
      .then((result) => {
        if (!controller.signal.aborted) setCandidateProducts(Array.isArray(result.products) ? result.products : [])
      })
      .catch(() => undefined)
    return () => controller.abort()
  }, [recommendationSignature])

  const total = cartTotal(cart)
  const recommendations = cart.length ? recommendCartProducts(candidateProducts, cart) : []

  return <section className="section shell">{cart.length === 0 ? <div className="empty-state"><h2>Nothing in your cart yet.</h2><p>Start with your pet, or search for a favorite brand.</p><Link className="primary-button" href="/shop">Start shopping</Link></div> : <><div className="checkout-grid"><div className="form-card">{cart.map((item) => { const { product, variant, quantity } = item; const key = cartLineKey(product.id, variant?.id); return <div className="cart-row" key={key}><StorefrontImage src={variant?.image?.url || product.image} alt={product.name} width={84} height={84} /><div><b>{product.name}</b><p>{variant ? productVariantLabel(variant) : product.brand}</p></div><div className="quantity"><button aria-label={`Decrease ${product.name}`} onClick={() => updateQuantity(key, quantity - 1)}><Minus /></button><span>{quantity}</span><button aria-label={`Increase ${product.name}`} onClick={() => updateQuantity(key, quantity + 1)}><Plus /></button></div><strong>{formatBDT(cartItemPrice(item) * quantity)}</strong></div>})}</div><aside className="summary-card"><h2>Order summary</h2><div className="summary-line"><span>Subtotal</span><b>{formatBDT(total)}</b></div><div className="summary-line"><span>Delivery</span><span>Calculated at checkout</span></div><div className="summary-line total"><span>Total</span><span>{formatBDT(total)}</span></div><Link href="/checkout" className="primary-button">Checkout · {formatBDT(total)}</Link></aside></div>{recommendations.length > 0 && <section className="cart-upsells" aria-labelledby="cart-upsells-title"><div className="section-heading"><div><p className="eyebrow">COMPLETE THEIR ROUTINE</p><h2 id="cart-upsells-title">You may also need</h2></div></div><div className="product-grid">{recommendations.map((item) => <ProductCard key={item.id} product={item} />)}</div></section>}</>}</section>
}
