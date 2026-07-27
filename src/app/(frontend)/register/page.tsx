import { CMSPage } from '@/components/cms-page'
import { RegistrationForm } from '@/components/registration-form'
import { utilityMetadata } from '@/lib/metadata'

export const dynamic = 'force-dynamic'

export const metadata = utilityMetadata('Register')

export default function RegisterPage() {
  return <CMSPage slug="register" eyebrow="CUSTOMER REGISTRATION" fallbackTitle="Create your Pet Zone account" requiredSlot="registration" applicationSlots={{ registration: <section className="section shell narrow-form"><RegistrationForm /></section> }} />
}
