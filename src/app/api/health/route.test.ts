import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  ensurePayloadWorker: vi.fn(),
  hasEmailConfiguration: vi.fn(),
}))

vi.mock('@/lib/payload-client', () => ({ ensurePayloadWorker: mocks.ensurePayloadWorker }))
vi.mock('@/lib/email-config', () => ({ hasEmailConfiguration: mocks.hasEmailConfiguration }))

import { GET } from './route'

describe('health route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.hasEmailConfiguration.mockReturnValue(true)
  })

  it('reports the configured email worker as initialized', async () => {
    mocks.ensurePayloadWorker.mockResolvedValue(true)

    const response = await GET()

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      status: 'ok',
      service: 'petzone',
      transactionalEmail: 'configured',
      payloadJobs: 'initialized',
    })
  })

  it('returns a degraded response when the worker cannot initialize', async () => {
    mocks.ensurePayloadWorker.mockResolvedValue(false)

    const response = await GET()

    expect(response.status).toBe(503)
    await expect(response.json()).resolves.toMatchObject({ status: 'degraded', payloadJobs: 'unavailable' })
  })
})
