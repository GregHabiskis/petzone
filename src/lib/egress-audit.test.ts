import { afterEach, describe, expect, it, vi } from 'vitest'

import { auditPayloadResult, getEgressAuditSnapshot, resetEgressAudit } from './egress-audit'

afterEach(() => {
  delete process.env.EGRESS_AUDIT
  resetEgressAudit()
  vi.restoreAllMocks()
})

describe('egress audit instrumentation', () => {
  it('records metadata and serialized byte counts without storing result contents', async () => {
    process.env.EGRESS_AUDIT = '1'
    vi.spyOn(console, 'info').mockImplementation(() => undefined)

    await auditPayloadResult({
      operation: 'test-read',
      collection: 'products',
      caller: 'test-reader',
      route: '/shop',
      depth: 1,
      limit: 20,
    }, async () => ({ docs: [{ email: 'not-recorded@example.com' }] }))

    const snapshot = getEgressAuditSnapshot()
    expect(snapshot.totalOperations).toBe(1)
    expect(snapshot.totalSerializedApplicationResultBytes).toBeGreaterThan(0)
    expect(snapshot.operations[0]).toMatchObject({ route: '/shop', calls: 1, documents: 1 })
    expect(JSON.stringify(snapshot)).not.toContain('not-recorded@example.com')
    expect(console.info).toHaveBeenCalledWith(expect.not.stringContaining('not-recorded@example.com'))
  })

  it('is a no-op when disabled', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => undefined)

    await auditPayloadResult({ operation: 'disabled', collection: 'products', caller: 'test-reader' }, async () => ({ docs: [] }))

    expect(getEgressAuditSnapshot().totalOperations).toBe(0)
    expect(console.info).not.toHaveBeenCalled()
  })
})
