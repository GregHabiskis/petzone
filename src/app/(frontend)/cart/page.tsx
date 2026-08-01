import { CartApplication } from '@/components/cart-application'
import { CMSPage } from '@/components/cms-page'
import { getStorefrontProducts } from '@/lib/storefront-products'

export const dynamic = 'force-dynamic'

export default async function CartPage() {
  const products = await getStorefrontProducts()
  return <CMSPage slug="cart" eyebrow="YOUR CART" fallbackTitle="Your cart" requiredSlot="cart" applicationSlots={{ cart: <CartApplication products={products} /> }} />
}
