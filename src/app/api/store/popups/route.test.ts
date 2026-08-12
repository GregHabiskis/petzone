import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getStorefrontPopup: vi.fn(),
  logPayloadDiagnostic: vi.fn(),
}))

vi.mock('@/lib/storefront-popups', () => ({ getStorefrontPopup: mocks.getStorefrontPopup }))
vi.mock('@/lib/payload-diagnostics', () => ({ logPayloadDiagnostic: mocks.logPayloadDiagnostic }))

import { GET } from './route'

describe('storefront popup route', () => {
  beforeEach(() => {
    mocks.getStorefrontPopup.mockReset()
    mocks.logPayloadDiagnostic.mockReset()
  })

  it('returns no popup without touching Payload on excluded routes', async () => {
    const response = await GET(new Request('http://localhost/api/store/popups?path=/checkout'))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ popup: null })
    expect(mocks.getStorefrontPopup).not.toHaveBeenCalled()
  })

  it('returns the sanitized popup with a short public cache policy', async () => {
    mocks.getStorefrontPopup.mockResolvedValue({ id: '1' })
    const response = await GET(new Request('http://localhost/api/store/popups?path=/shop'))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ popup: { id: '1' } })
    expect(response.headers.get('cache-control')).toContain('max-age=30')
  })

  it('returns a safe 503 when the reader fails', async () => {
    mocks.getStorefrontPopup.mockRejectedValue(new Error('database unavailable'))
    const response = await GET(new Request('http://localhost/api/store/popups?path=/shop'))
    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({ error: 'Promotions are temporarily unavailable. Please try again.' })
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(mocks.logPayloadDiagnostic).toHaveBeenCalledOnce()
  })
})
