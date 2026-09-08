import { CMSPage } from '@/components/cms-page'
import { pageMetadata } from '@/lib/metadata'

export const dynamic = 'force-dynamic'

export function generateMetadata() {
  return pageMetadata('offer-zone', { title: 'Offer Zone', description: 'Current Pet Zone offers and savings.' })
}

export default async function OfferPage() {
  return <CMSPage slug="offer-zone" eyebrow="OFFER ZONE" hideHero fallbackTitle="Offer Zone" />
}
