import { Suspense } from 'react'
import { ShopCatalog } from '@/components/shop-catalog'
import { getStorefrontBrands, getStorefrontProducts } from '@/lib/storefront-products'

export const dynamic = 'force-dynamic'

export default async function ShopPage() {
  const [products, brands] = await Promise.all([getStorefrontProducts(), getStorefrontBrands()])
  return (
    <Suspense fallback={<section className="section shell" aria-busy="true">Loading products...</section>}>
      <ShopCatalog products={products} brands={brands} />
    </Suspense>
  )
}
