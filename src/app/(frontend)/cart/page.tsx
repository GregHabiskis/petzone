import { CartApplication } from '@/components/cart-application'
import { CMSPage } from '@/components/cms-page'

export default function CartPage() {
  return <CMSPage slug="cart" eyebrow="YOUR CART" fallbackTitle="Your cart" requiredSlot="cart" applicationSlots={{ cart: <CartApplication /> }} />
}
