import { CMSPage } from '@/components/cms-page'
import { pageMetadata } from '@/lib/metadata'

export function generateMetadata() {
  return pageMetadata('privacy-policy', { title: 'Privacy Policy' })
}
export const dynamic = 'force-dynamic'

export default function Page() {
  return <CMSPage slug="privacy-policy" eyebrow="PRIVACY" />
}
