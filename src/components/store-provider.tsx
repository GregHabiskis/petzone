'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { addCartItem, cartLineKey, type CartItem, type Product, type ProductImage, type ProductVariant } from '@/lib/commerce'
import { FALLBACK_PRODUCT_IMAGE, storefrontImageSrc } from '@/lib/media-url'
import { analyticsItem, trackEcommerceEvent } from '@/lib/tracking'

type StoreContextValue = {
  cart: CartItem[]
  products: Product[]
  cartDrawerOpen: boolean
  openCartDrawer: () => void
  closeCartDrawer: () => void
  addToCart: (product: Product, variant?: ProductVariant) => void
  updateQuantity: (id: string, quantity: number) => void
  clearCart: () => void
}

const StoreContext = createContext<StoreContextValue | null>(null)

const CART_STORAGE_KEY = 'petzone-cart-v2'

/** Persisted cart data is untrusted input — validate the shape before rendering. */
function sanitizeCartItem(value: unknown): CartItem | null {
  if (!value || typeof value !== 'object') return null
  const item = value as { product?: unknown; variant?: unknown; quantity?: unknown }
  const product = item.product as Partial<Product> | undefined
  if (!product || typeof product !== 'object') return null
  if (typeof product.id !== 'string' || typeof product.slug !== 'string') return null
  if (typeof product.price !== 'number' || !Number.isFinite(product.price) || product.price < 0) return null
  if (typeof product.weightGrams !== 'number' || !Number.isFinite(product.weightGrams) || product.weightGrams < 0) return null
  if (typeof product.name !== 'string' || !product.name) return null
  if (typeof product.brand !== 'string' || typeof product.category !== 'string') return null
  const image = storefrontImageSrc(typeof product.image === 'string' ? product.image : undefined, FALLBACK_PRODUCT_IMAGE)
  const petTypes = Array.isArray(product.petTypes)
    ? product.petTypes.filter((pet): pet is string => typeof pet === 'string' && pet.length > 0)
    : undefined
  const variant = item.variant as Partial<ProductVariant> | undefined
  if (variant) {
    if (typeof variant.id !== 'string' || typeof variant.sku !== 'string' || typeof variant.price !== 'number' || typeof variant.weightGrams !== 'number') return null
    if (typeof variant.name !== 'string' || !variant.name) return null
  }
  const variantOptions = variant?.options
  if (variantOptions !== undefined && (!variantOptions || typeof variantOptions !== 'object' || Array.isArray(variantOptions) || Object.values(variantOptions).some((value) => typeof value !== 'string'))) return null
  const rawVariantImage = variant?.image
  let variantImage: ProductImage | undefined
  if (rawVariantImage !== undefined) {
    if (!rawVariantImage || typeof rawVariantImage !== 'object' || typeof rawVariantImage.id !== 'string' || typeof rawVariantImage.url !== 'string' || typeof rawVariantImage.alt !== 'string') return null
    variantImage = {
      id: rawVariantImage.id,
      url: storefrontImageSrc(rawVariantImage.url, FALLBACK_PRODUCT_IMAGE),
      ...(typeof rawVariantImage.thumbnailURL === 'string' ? { thumbnailURL: storefrontImageSrc(rawVariantImage.thumbnailURL, FALLBACK_PRODUCT_IMAGE) } : {}),
      alt: rawVariantImage.alt,
      ...(typeof rawVariantImage.width === 'number' ? { width: rawVariantImage.width } : {}),
      ...(typeof rawVariantImage.height === 'number' ? { height: rawVariantImage.height } : {}),
    }
  }
  if (product.variants?.length && !variant) return null
  const quantity = Number(item.quantity)
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return null
  return {
    product: {
      ...(product as Product),
      image,
      ...(petTypes?.length ? { petTypes } : {}),
    },
    ...(variant ? { variant: { ...variant, ...(variantOptions ? { options: variantOptions } : {}), ...(variantImage ? { image: variantImage } : {}) } as ProductVariant } : {}),
    quantity,
  }
}

function readStoredCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.map(sanitizeCartItem).filter((item): item is CartItem => item !== null)
  } catch {
    localStorage.removeItem(CART_STORAGE_KEY)
    return []
  }
}

export function StoreProvider({ children, products = [] }: { children: React.ReactNode; products?: Product[] }) {
  const [cart, setCart] = useState<CartItem[]>([])
  // The restore read must complete before any write, or the empty initial
  // state overwrites the persisted cart on every page load.
  const [hydrated, setHydrated] = useState(false)
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false)
  const openCartDrawer = useCallback(() => setCartDrawerOpen(true), [])
  const closeCartDrawer = useCallback(() => setCartDrawerOpen(false), [])

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setCart(readStoredCart())
      setHydrated(true)
    }, 0)
    return () => window.clearTimeout(timeout)
  }, [])

  useEffect(() => {
    if (hydrated) localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart))
  }, [cart, hydrated])

  const value = useMemo<StoreContextValue>(() => ({
    cart,
    products,
    cartDrawerOpen,
    openCartDrawer,
    closeCartDrawer,
    addToCart: (product, variant) => {
      if (!product.inStock || (product.variants?.length && !variant) || (variant && !variant.inStock)) return
      const item = { product, ...(variant ? { variant } : {}), quantity: 1 }
      setCart((items) => addCartItem(items, product, variant))
      setCartDrawerOpen(true)
      trackEcommerceEvent({ name: 'add_to_cart', currency: 'BDT', value: analyticsItem(item).price, items: [analyticsItem(item)] })
    },
    updateQuantity: (id, quantity) => {
      const current = cart.find((item) => cartLineKey(item.product.id, item.variant?.id) === id || item.product.id === id)
      if (!current || quantity === current.quantity) return
      const difference = quantity - current.quantity
      const eventItem = analyticsItem({ ...current, quantity: Math.abs(difference) })
      trackEcommerceEvent({ name: difference > 0 ? 'add_to_cart' : 'remove_from_cart', currency: 'BDT', value: eventItem.price * eventItem.quantity, items: [eventItem] })
      setCart((items) => quantity < 1 ? items.filter((item) => cartLineKey(item.product.id, item.variant?.id) !== id && item.product.id !== id) : items.map((item) => cartLineKey(item.product.id, item.variant?.id) === id || item.product.id === id ? { ...item, quantity } : item))
    },
    clearCart: () => setCart([]),
  }), [cart, cartDrawerOpen, closeCartDrawer, openCartDrawer, products])

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const value = useContext(StoreContext)
  if (!value) throw new Error('useStore must be used inside StoreProvider')
  return value
}
