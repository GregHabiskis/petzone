'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { consumeSensitiveAuthTokenFromBrowserURL } from '@/lib/sensitive-query-params'

function useSensitiveAuthToken() {
  const captured = useRef<string | null>(null)
  const [state, setState] = useState({ ready: false, token: '' })
  useEffect(() => {
    if (captured.current === null) captured.current = consumeSensitiveAuthTokenFromBrowserURL()
    setState({ ready: true, token: captured.current })
  }, [])
  return state
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setMessage('')
    await fetch('/api/store/forgot-password', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) })
    setPending(false); setMessage('If an account uses that email, a reset link will arrive shortly.')
  }
  return <form className="form-card" onSubmit={submit}><p className="eyebrow">ACCOUNT SECURITY</p><h1>Forgot your password?</h1><p>Enter your customer email and we will send a secure reset link.</p><div className="field"><label htmlFor="forgot-email">Email</label><input id="forgot-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></div>{message && <p role="status">{message}</p>}<button className="primary-button" disabled={pending}>{pending ? 'Sending…' : 'Send reset link'}</button></form>
}

export function ResetPasswordForm() {
  const { ready, token } = useSensitiveAuthToken()
  const router = useRouter(); const [password, setPassword] = useState(''); const [message, setMessage] = useState(''); const [pending, setPending] = useState(false)
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setMessage('')
    const response = await fetch('/api/store/reset-password', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include', body: JSON.stringify({ token, password }) })
    setPending(false)
    if (!response.ok) return setMessage('The reset link is invalid or expired.')
    const result = await response.json() as { authenticated?: boolean }
    if (result.authenticated === false) return setMessage('Password updated. Verify your email before signing in.')
    router.push('/account'); router.refresh()
  }
  return <form className="form-card" onSubmit={submit}><p className="eyebrow">ACCOUNT SECURITY</p><h1>Set a new password</h1><div className="field"><label htmlFor="reset-password">New password</label><input id="reset-password" type="password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required /></div>{message && <p className="form-error" role="alert">{message}</p>}<button className="primary-button" disabled={pending || !ready || !token}>{pending ? 'Updating…' : 'Update password'}</button></form>
}

export function VerifyEmailForm() {
  const { ready, token } = useSensitiveAuthToken()
  const attempted = useRef(false)
  const router = useRouter(); const [message, setMessage] = useState(''); const [pending, setPending] = useState(true)
  useEffect(() => {
    if (!ready || attempted.current) return
    if (!token) return
    attempted.current = true
    fetch('/api/store/verify-email', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) })
      .then((response) => { setPending(false); if (!response.ok) return setMessage('The verification link is invalid or expired.'); setMessage('Your email is verified. You can now sign in.') })
      .catch(() => { setPending(false); setMessage('The verification link is invalid or expired.') })
  }, [ready, token])
  const visiblePending = !ready || Boolean(token && pending)
  const visibleMessage = visiblePending ? 'Verifying your email…' : token ? message : 'The verification link is invalid or expired.'
  return <div className="form-card"><p className="eyebrow">ACCOUNT SECURITY</p><h1>Email verification</h1><p role="status">{visibleMessage}</p>{!visiblePending && visibleMessage.includes('verified') && <button className="primary-button" onClick={() => router.push('/account')}>Go to account</button>}</div>
}
