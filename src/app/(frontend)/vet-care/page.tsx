import Link from 'next/link'
import { AppointmentForm } from '@/components/appointment-form'
import { CMSPage } from '@/components/cms-page'
import { getCurrentUser } from '@/lib/current-user'
import { pageMetadata } from '@/lib/metadata'

export const dynamic = 'force-dynamic'

export function generateMetadata() {
  return pageMetadata('vet-care', { title: 'Vet Care Center', description: 'Veterinary care and appointment requests in Khulna.' })
}

export default async function VetCarePage() {
  const { user } = await getCurrentUser()
  const appointment = <section className="section shell narrow-form" id="appointment">{user ? <AppointmentForm /> : <div className="form-card"><p className="eyebrow">ACCOUNT REQUIRED</p><h2>Sign in before booking.</h2><p>Appointment requests are stored with your customer account so you can manage them securely.</p><div className="hero-actions"><Link className="primary-button" href="/account">Sign in</Link><Link className="secondary-button" href="/register">Create account</Link></div></div>}</section>
  return <CMSPage slug="vet-care" eyebrow="PET ZONE VET CARE CENTER" fallbackTitle="Vet Care Center" requiredSlot="vetAppointment" applicationSlots={{ vetAppointment: appointment }} />
}
