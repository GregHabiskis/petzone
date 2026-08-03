import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ getPayload: vi.fn() }))

vi.mock('payload', () => ({ getPayload: mocks.getPayload }))
vi.mock('@payload-config', () => ({ default: {} }))

async function loadClient() {
  vi.resetModules()
  return import('./payload-client')
}

afterEach(() => {
  mocks.getPayload.mockReset()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('Payload client initialization', () => {
  it('shares only the in-flight initialization promise', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    let resolve: (value: { id: string }) => void = () => undefined
    const initialization = new Promise<{ id: string }>((nextResolve) => { resolve = nextResolve })
    mocks.getPayload.mockReturnValue(initialization)
    const { getPayloadClient } = await loadClient()

    const first = getPayloadClient('first-reader')
    const second = getPayloadClient('second-reader')
    resolve({ id: 'shared' })

    const [firstClient, secondClient] = await Promise.all([first, second])
    expect(firstClient).toBe(secondClient)
    expect(mocks.getPayload).toHaveBeenCalledTimes(1)
  })

  it('clears the shared promise after rejection and rethrows the same error', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    const error = new Error('initialization failed')
    const client = { id: 'recovered' }
    mocks.getPayload.mockRejectedValueOnce(error).mockResolvedValueOnce(client)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { getPayloadClient } = await loadClient()

    await expect(getPayloadClient('failed-reader')).rejects.toBe(error)
    await expect(getPayloadClient('recovered-reader')).resolves.toBe(client)
    expect(mocks.getPayload).toHaveBeenCalledTimes(2)
  })
})
