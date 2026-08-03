export type ProductSeo = {
  title?: string
  description?: string
  image?: string
  canonical?: string
}

export type ProductImage = {
  id: string
  url: string
  thumbnailURL?: string
  alt: string
  width?: number
  height?: number
}

export type ProductOptionGroups = Record<string, string[]>

export type ProductVariant = {
  id: string
  name: string
  sku: string
  price: number
  weightGrams: number
  stock: number
  inStock: boolean
  compareAtPrice?: number
  options?: Record<string, string>
  image?: ProductImage
}

export type Product = {
  id: string
  slug: string
  sku?: string
  name: string
  description?: string
  shortDescription?: string
  brand: string
  category: string
  /** All applicable pet types from Payload; used for shop `?pet=` filtering. */
  petTypes?: string[]
  price: number
  weightGrams: number
  compareAtPrice?: number
  image: string
  inStock: boolean
  variants?: ProductVariant[]
  featured?: boolean
  featuredOrder?: number
  badge?: string
  attributes?: ProductOptionGroups
  /** Optional CMS overrides; blank fields use storefront defaults at render time. */
  seo?: ProductSeo
}

export const CATALOG_PETS = ['Cat', 'Dog', 'Bird', 'Rabbit', 'Fish'] as const

export function normalizePetFilter(value: string | null | undefined): string {
  if (!value) return 'All'
  const trimmed = value.trim()
  if (!trimmed || trimmed.toLocaleLowerCase() === 'all') return 'All'
  const match = CATALOG_PETS.find((pet) => pet.toLocaleLowerCase() === trimmed.toLocaleLowerCase())
  return match ?? 'All'
}

function productPetKeys(product: CatalogFilterProduct): string[] {
  const fromTypes = Array.isArray(product.petTypes)
    ? product.petTypes.filter((pet): pet is string => typeof pet === 'string' && pet.length > 0)
    : []
  if (fromTypes.length) return fromTypes
  return product.category ? [product.category] : []
}

export type CartItem = { product: Product; variant?: ProductVariant; quantity: number }

export const cartLineKey = (productID: string, variantID?: string) => `${productID}:${variantID || 'base'}`
export const cartItemPrice = (item: CartItem) => item.variant?.price ?? item.product.price
export const cartItemWeight = (item: CartItem) => item.variant?.weightGrams ?? item.product.weightGrams

export function productOptionGroups(product: Product): ProductOptionGroups {
  const groups: ProductOptionGroups = {}
  for (const [name, values] of Object.entries(product.attributes ?? {})) {
    const normalized = values.filter((value): value is string => typeof value === 'string' && value.length > 0)
    if (normalized.length) groups[name] = [...new Set(normalized)]
  }
  if (Object.keys(groups).length) return groups

  // Legacy variants without parent attributes still get a deterministic
  // single-choice selector instead of returning to a flattened SKU dropdown.
  const names = [...new Set((product.variants ?? []).map((variant) => variant.name).filter(Boolean))]
  return names.length ? { Option: names } : {}
}

export function productVariantLabel(variant: ProductVariant): string {
  const options = Object.entries(variant.options ?? {}).map(([name, value]) => `${name}: ${value}`)
  return options.length ? options.join(' · ') : `${variant.name} · ${variant.sku}`
}

export type ProductPriceRange = { min: number; max: number }

export function productPriceRange(product: Product): ProductPriceRange | undefined {
  const prices = (product.variants ?? []).map((variant) => variant.price).filter(Number.isFinite)
  if (prices.length) return { min: Math.min(...prices), max: Math.max(...prices) }
  return undefined
}

export function addCartItem(items: CartItem[], product: Product, variant?: ProductVariant): CartItem[] {
  if (product.variants?.length && !variant) return items
  const key = cartLineKey(product.id, variant?.id)
  const existing = items.find((item) => cartLineKey(item.product.id, item.variant?.id) === key)
  if (!existing) return [...items, { product, ...(variant ? { variant } : {}), quantity: 1 }]
  return items.map((item) => cartLineKey(item.product.id, item.variant?.id) === key ? { ...item, quantity: item.quantity + 1 } : item)
}

export function cartTotal(items: CartItem[]): number {
  return items.reduce((total, item) => total + cartItemPrice(item) * item.quantity, 0)
}

export function cartWeightGrams(items: CartItem[]): number {
  return items.reduce((total, item) => total + cartItemWeight(item) * item.quantity, 0)
}

export type ShippingMethod = 'home_delivery' | 'local_pickup'
export type PaymentMethod = 'bkash' | 'bank_transfer' | 'cash_on_delivery'

export function shippingQuote(weightGrams: number, method: ShippingMethod) {
  if (method === 'local_pickup') return { shippingClass: 'Local Pickup', rate: 0 }
  if (weightGrams <= 1000) return { shippingClass: 'Light Weight', rate: 50 }
  if (weightGrams <= 10000) return { shippingClass: 'Medium Weight', rate: 100 }
  if (weightGrams <= 20000) return { shippingClass: 'Heavy Weight', rate: 150 }
  return { shippingClass: 'Very Heavy Weight', rate: 200 }
}

export function bKashFee(amount: number): number {
  return Math.round(amount * 0.0185 * 100) / 100
}

export function checkoutTotal(subtotal: number, shipping: number, payment: PaymentMethod): number {
  const beforeFee = subtotal + shipping
  return beforeFee + (payment === 'bkash' ? bKashFee(beforeFee) : 0)
}

export type ProductFilters = { query: string; brand: string; pet?: string; minPrice?: number; maxPrice?: number }
export type CatalogFilterProduct = Pick<Product, 'name' | 'brand' | 'category' | 'petTypes' | 'price'>

export function normalizeCatalogFilters(
  products: CatalogFilterProduct[],
  values: { query?: string | null; brand?: string | null; pet?: string | null; minPrice?: string | null; maxPrice?: string | null },
) {
  const prices = products.map((product) => product.price)
  const priceFloor = prices.length ? Math.min(...prices) : 0
  const priceCeiling = prices.length ? Math.max(...prices) : 0
  const parsePrice = (value: string | null | undefined, fallback: number) => {
    const parsed = Number(value)
    return value && Number.isFinite(parsed) ? Math.min(priceCeiling, Math.max(priceFloor, parsed)) : fallback
  }
  let minPrice = parsePrice(values.minPrice, priceFloor)
  let maxPrice = parsePrice(values.maxPrice, priceCeiling)
  if (minPrice > maxPrice) [minPrice, maxPrice] = [maxPrice, minPrice]
  return {
    query: values.query?.trim() ?? '',
    brand: values.brand?.trim() && values.brand.trim().length <= 100 ? values.brand.trim() : 'All',
    pet: normalizePetFilter(values.pet),
    minPrice,
    maxPrice,
    priceFloor,
    priceCeiling,
  }
}

export function filterProducts<T extends CatalogFilterProduct>(products: T[], filters: ProductFilters): T[] {
  const query = filters.query.trim().toLocaleLowerCase()
  const pet = filters.pet && filters.pet !== 'All' ? filters.pet.toLocaleLowerCase() : ''
  const minPrice = Number.isFinite(filters.minPrice) ? Number(filters.minPrice) : Number.NEGATIVE_INFINITY
  const maxPrice = Number.isFinite(filters.maxPrice) ? Number(filters.maxPrice) : Number.POSITIVE_INFINITY
  return products.filter((product) => {
    const pets = productPetKeys(product)
    const haystack = `${product.name} ${product.brand} ${product.category} ${pets.join(' ')}`.toLocaleLowerCase()
    const petMatches = !pet || pets.some((value) => value.toLocaleLowerCase() === pet)
    return (!query || haystack.includes(query))
      && (filters.brand === 'All' || product.brand === filters.brand)
      && petMatches
      && product.price >= minPrice
      && product.price <= maxPrice
  })
}

export function recommendCartProducts(products: Product[], cart: CartItem[], limit = 4): Product[] {
  if (limit <= 0 || cart.length === 0) return []
  const cartIds = new Set(cart.map(({ product }) => product.id))
  const petKeys = new Set(cart.flatMap(({ product }) => productPetKeys(product).map((pet) => pet.toLocaleLowerCase())))
  const brands = new Set(cart.map(({ product }) => product.brand))
  const seen = new Set<string>()

  return products
    .map((product, index) => ({
      product,
      index,
      categoryMatch: productPetKeys(product).some((pet) => petKeys.has(pet.toLocaleLowerCase())) ? 1 : 0,
      brandMatch: brands.has(product.brand) ? 1 : 0,
    }))
    .filter(({ product }) => {
      if (!product.inStock || cartIds.has(product.id) || seen.has(product.id)) return false
      seen.add(product.id)
      return true
    })
    .sort((a, b) => b.categoryMatch - a.categoryMatch || b.brandMatch - a.brandMatch || a.index - b.index)
    .slice(0, limit)
    .map(({ product }) => product)
}

export const formatBDT = (amount: number) => `৳ ${new Intl.NumberFormat('en-BD').format(amount)}`
