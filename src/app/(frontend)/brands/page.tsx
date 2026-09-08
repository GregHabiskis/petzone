import Link from 'next/link'
import { CMSPage } from '@/components/cms-page'
import { pageMetadata } from '@/lib/metadata'
import { getStorefrontBrands } from '@/lib/storefront-products'

export function generateMetadata() {
  return pageMetadata('brands', { title: 'Shop by Brands', description: 'Browse trusted pet food and care brands available at Pet Zone Bangladesh.' })
}
export const dynamic = 'force-dynamic'

export default async function BrandsPage() {
  const brands = await getStorefrontBrands()
  const directory = <section className="section shell"><div className="brand-grid">{brands.map((brand) => <Link className="brand-card" key={brand} href={`/shop?brand=${encodeURIComponent(brand)}`}>{brand}</Link>)}</div></section>
  return <CMSPage slug="brands" eyebrow="SHOP BY BRANDS" hideHero fallbackTitle="Shop by Brands" requiredSlot="brandDirectory" applicationSlots={{ brandDirectory: directory }} />
}
