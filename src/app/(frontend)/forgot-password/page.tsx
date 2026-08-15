import { utilityMetadata } from '@/lib/metadata'
import { ForgotPasswordForm } from '@/components/password-reset-forms'

export const metadata = utilityMetadata('Forgot password')

export default function ForgotPasswordPage() {
  return <section className="section shell narrow-form"><ForgotPasswordForm /></section>
}
