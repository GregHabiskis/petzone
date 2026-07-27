import { CMSPage } from '@/components/cms-page'
import { pageMetadata } from '@/lib/metadata'

export function generateMetadata() {
  return pageMetadata('about', { title: 'About Us', description: 'Learn about Pet Zone, a trusted pet food and accessories destination in Bangladesh.' })
}
export const dynamic = 'force-dynamic'

export default function Page() {
  return <CMSPage slug="about" eyebrow="ABOUT PET ZONE" />
}
