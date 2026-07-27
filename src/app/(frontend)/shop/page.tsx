import { Suspense } from 'react'
import { CMSPage } from '@/components/cms-page'
import { ShopCatalog } from '@/components/shop-catalog'
import { pageMetadata } from '@/lib/metadata'
import { getStorefrontBrands, getStorefrontProducts } from '@/lib/storefront-products'

export const dynamic = 'force-dynamic'

export function generateMetadata() {
  return pageMetadata('shop', { title: 'Shop Pet Products', description: 'Shop authentic pet food, accessories and care products in Bangladesh.' })
}

export default async function ShopPage() {
  const [products, brands] = await Promise.all([getStorefrontProducts(), getStorefrontBrands()])
  const catalog = (
    <Suspense fallback={<section className="section shell" aria-busy="true">Loading products...</section>}>
      <ShopCatalog products={products} brands={brands} />
    </Suspense>
  )
  return <CMSPage slug="shop" eyebrow="SHOP" fallbackTitle="Shop" requiredSlot="shopCatalog" applicationSlots={{ shopCatalog: catalog }} />
}
