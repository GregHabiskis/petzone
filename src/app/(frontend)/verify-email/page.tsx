import { utilityMetadata } from '@/lib/metadata'
import { VerifyEmailForm } from '@/components/password-reset-forms'

export const metadata = utilityMetadata('Verify email')

export default function VerifyEmailPage() {
  return <section className="section shell narrow-form"><VerifyEmailForm /></section>
}
