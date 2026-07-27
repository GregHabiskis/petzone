import { CMSPage } from '@/components/cms-page'
import { pageMetadata } from '@/lib/metadata'

export function generateMetadata() {
  return pageMetadata('return-and-refund-policy', { title: 'Return & Refund Policy' })
}
export const dynamic = 'force-dynamic'

export default function Page() {
  return <CMSPage slug="return-and-refund-policy" eyebrow="CUSTOMER CARE" />
}
