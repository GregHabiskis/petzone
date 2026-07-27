'use client'

import { useEffect, useRef } from 'react'
import type { Product } from '@/lib/commerce'
import { analyticsItem, trackEcommerceEvent } from '@/lib/tracking'

export function ProductViewTracker({ product }: { product: Product }) {
  const tracked = useRef(false)

  useEffect(() => {
    if (tracked.current) return
    tracked.current = true
    trackEcommerceEvent({
      name: 'view_item',
      currency: 'BDT',
      value: product.price,
      items: [analyticsItem({ product, quantity: 1 })],
    })
  }, [product])

  return null
}
