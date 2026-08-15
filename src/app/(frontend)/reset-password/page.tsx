import { utilityMetadata } from '@/lib/metadata'
import { ResetPasswordForm } from '@/components/password-reset-forms'

export const metadata = utilityMetadata('Reset password')

export default function ResetPasswordPage() {
  return <section className="section shell narrow-form"><ResetPasswordForm /></section>
}
