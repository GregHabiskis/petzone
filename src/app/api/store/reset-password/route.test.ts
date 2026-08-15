import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getPayloadClient: vi.fn(),
  resetPassword: vi.fn(),
}))

vi.mock('@/lib/payload-client', () => ({ getPayloadClient: mocks.getPayloadClient }))

import { CUSTOMER_SESSION_COOKIE } from '@/lib/customer-session'
import { POST } from './route'

function request() {
  return new Request('https://petzone.com.bd/api/store/reset-password', {
    method: 'POST',
    headers: { 'content-type': 'application/json', host: 'petzone.com.bd', origin: 'https://petzone.com.bd' },
    body: JSON.stringify({ token: 'valid-reset-token-value', password: 'strong-password' }),
  })
}

describe('storefront password reset', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getPayloadClient.mockResolvedValue({ resetPassword: mocks.resetPassword })
  })

  it('does not issue a storefront session to an unverified customer', async () => {
    mocks.resetPassword.mockResolvedValue({ token: 'session-token', user: { id: 7, _verified: false } })

    const response = await POST(request())

    expect(response.status).toBe(200)
    expect(response.headers.get('set-cookie')).toBeNull()
    await expect(response.json()).resolves.toMatchObject({ authenticated: false })
  })

  it('issues a storefront session after a verified customer resets their password', async () => {
    mocks.resetPassword.mockResolvedValue({ token: 'session-token', user: { id: 7, _verified: true } })

    const response = await POST(request())

    expect(response.status).toBe(200)
    expect(response.headers.get('set-cookie')).toContain(`${CUSTOMER_SESSION_COOKIE}=session-token`)
    await expect(response.json()).resolves.toMatchObject({ authenticated: true })
  })
})
