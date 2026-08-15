import { afterEach, describe, expect, it, vi } from 'vitest'
import { logPayloadDiagnostic } from './payload-diagnostics'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Payload diagnostics', () => {
  it('redacts connection credentials while preserving error context', () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const error = new Error('failed for postgresql://db-user:db-password@example.test/postgres password=super-secret')

    logPayloadDiagnostic({ event: 'payload-initialization-failed', operation: 'test-init' }, error)

    expect(errorLog).toHaveBeenCalledTimes(1)
    const output = String(errorLog.mock.calls[0]?.[0])
    expect(output).toContain('payload-initialization-failed')
    expect(output).toContain('test-init')
    expect(output).toContain('failed for')
    expect(output).not.toContain('db-password')
    expect(output).not.toContain('super-secret')
  })

  it('redacts authentication tokens in diagnostic URLs', () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    logPayloadDiagnostic({ event: 'payload-initialization-failed', operation: 'test-token' }, new Error('GET /reset-password?token=auth-secret&next=%2Faccount'))
    expect(String(errorLog.mock.calls[0]?.[0])).not.toContain('auth-secret')
  })
})
