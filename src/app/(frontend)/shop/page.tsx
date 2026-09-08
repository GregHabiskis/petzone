import { Suspense } from 'react'
import { CMSPage } from '@/components/cms-page'
import { ShopCatalog } from '@/components/shop-catalog'
import { pageMetadata } from '@/lib/metadata'
import { getStorefrontBrands, getStorefrontCatalogPage } from '@/lib/storefront-products'

export const dynamic = 'force-dynamic'

export function generateMetadata() {
  return pageMetadata('shop', { title: 'Shop Pet Products', description: 'Shop authentic pet food, accessories and care products in Bangladesh.' })
}

type SearchParams = Record<string, string | string[] | undefined>

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

export default async function ShopPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams
  const [catalogPage, brands] = await Promise.all([
    getStorefrontCatalogPage({
      query: firstParam(params.q),
      brand: firstParam(params.brand),
      pet: firstParam(params.pet),
      minPrice: firstParam(params.minPrice),
      maxPrice: firstParam(params.maxPrice),
      page: firstParam(params.page),
      limit: firstParam(params.limit),
    }),
    getStorefrontBrands(),
  ])
  const catalog = (
    <Suspense fallback={<section className="section shell" aria-busy="true">Loading products...</section>}>
      <ShopCatalog products={catalogPage.products} brands={brands} catalog={catalogPage} />
    </Suspense>
  )
  return <CMSPage slug="shop" eyebrow="SHOP" hideHero fallbackTitle="Shop" requiredSlot="shopCatalog" applicationSlots={{ shopCatalog: catalog }} />
}
