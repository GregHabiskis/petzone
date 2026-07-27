import { CMSPage } from '@/components/cms-page'
import { pageMetadata } from '@/lib/metadata'
import { getStorefrontProducts } from '@/lib/storefront-products'

export const dynamic = 'force-dynamic'

export function generateMetadata() {
  return pageMetadata('offer-zone', { title: 'Offer Zone', description: 'Current Pet Zone offers and savings.' })
}

export default async function OfferPage() {
  const products = await getStorefrontProducts()
  return <CMSPage slug="offer-zone" eyebrow="OFFER ZONE" fallbackTitle="Offer Zone" products={products} />
}
