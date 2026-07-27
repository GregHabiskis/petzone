import Link from 'next/link'
import { LoginForm, LogoutButton } from '@/components/auth-forms'
import { CMSPage } from '@/components/cms-page'
import { DeleteAccountButton } from '@/components/delete-account-button'
import { getCurrentUser } from '@/lib/current-user'
import { utilityMetadata } from '@/lib/metadata'

export const metadata = utilityMetadata('My Account')

export const dynamic = 'force-dynamic'

export default async function AccountPage() {
  const { user } = await getCurrentUser()
  const account = !user
    ? <section className="section shell auth-grid"><LoginForm /><div className="form-card"><p className="eyebrow">NEW TO PET ZONE?</p><h2>Create an account first.</h2><p>Checkout and order tracking are available only to registered customers. Guest checkout and guest tracking are disabled.</p><Link className="primary-button" href="/register">Create customer account</Link></div></section>
    : <section className="section shell"><div className="form-card account-card"><h2>Hello, {String(user.firstName || 'customer')}.</h2><dl><div><dt>Name</dt><dd>{String(user.firstName)} {String(user.lastName)}</dd></div><div><dt>Phone</dt><dd>{String(user.phone)}</dd></div><div><dt>Email</dt><dd>{user.email ? String(user.email) : 'Not provided'}</dd></div><div><dt>Delivery address</dt><dd>{String(user.streetAddress)}, {String(user.city)} {String(user.postalCode)}</dd></div></dl><div className="hero-actions"><Link className="primary-button" href="/orders">View orders</Link><Link className="secondary-button" href="/vet-care">Book vet care</Link><LogoutButton /></div><hr className="account-divider" /><DeleteAccountButton /></div></section>
  return <CMSPage slug="account" eyebrow="MY ACCOUNT" fallbackTitle="My account" requiredSlot="account" applicationSlots={{ account }} />
}
