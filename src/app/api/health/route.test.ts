import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getPayloadClient: vi.fn(),
  hasEmailConfiguration: vi.fn(),
}))

vi.mock('@/lib/payload-client', () => ({ getPayloadClient: mocks.getPayloadClient }))
vi.mock('@/lib/email-config', () => ({ hasEmailConfiguration: mocks.hasEmailConfiguration }))

import { GET } from './route'

describe('health route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.hasEmailConfiguration.mockReturnValue(true)
  })

  it('reports Payload and transactional email as configured', async () => {
    mocks.getPayloadClient.mockResolvedValue({})

    const response = await GET()

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      status: 'ok',
      service: 'petzone',
      transactionalEmail: 'configured',
      payloadJobs: 'configured',
    })
  })

  it('returns a degraded response when the worker cannot initialize', async () => {
    mocks.getPayloadClient.mockRejectedValue(new Error('Payload unavailable'))

    const response = await GET()

    expect(response.status).toBe(503)
    await expect(response.json()).resolves.toMatchObject({ status: 'degraded', payloadJobs: 'unavailable' })
  })
})
