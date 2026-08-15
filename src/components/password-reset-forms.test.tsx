import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const router = { push: vi.fn(), refresh: vi.fn() }
vi.mock('next/navigation', () => ({ useRouter: () => router }))

import { ResetPasswordForm, VerifyEmailForm } from './password-reset-forms'

describe('password reset forms', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.history.replaceState({}, '', '/reset-password?next=%2Faccount#token=secret-token&source=email')
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('captures the reset token from the fragment without serializing it through the page', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true, authenticated: true }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    render(<ResetPasswordForm />)

    await waitFor(() => expect(window.location.hash).toBe('#source=email'))
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'strong-password' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Update password' }).closest('form')!)

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/store/reset-password', expect.objectContaining({ body: JSON.stringify({ token: 'secret-token', password: 'strong-password' }) })))
  })

  it('does not imply login when an unverified customer resets their password', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true, authenticated: false }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    render(<ResetPasswordForm />)

    await waitFor(() => expect(window.location.hash).toBe('#source=email'))
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'strong-password' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Update password' }).closest('form')!)

    expect(await screen.findByRole('alert')).toHaveTextContent('Verify your email before signing in.')
    expect(router.push).not.toHaveBeenCalled()
  })

  it('captures and submits a verification token from the fragment once', async () => {
    window.history.replaceState({}, '', '/verify-email#token=verification-secret')
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    render(<VerifyEmailForm />)

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/store/verify-email', expect.objectContaining({ body: JSON.stringify({ token: 'verification-secret' }) })))
    expect(window.location.hash).toBe('')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
