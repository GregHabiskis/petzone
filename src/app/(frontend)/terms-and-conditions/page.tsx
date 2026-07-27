import { CMSPage } from '@/components/cms-page'
import { pageMetadata } from '@/lib/metadata'

export function generateMetadata() {
  return pageMetadata('terms-and-conditions', { title: 'Terms & Conditions' })
}
export const dynamic = 'force-dynamic'

export default function Page() {
  return <CMSPage slug="terms-and-conditions" eyebrow="LEGAL" />
}
