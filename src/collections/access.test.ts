import type { Access } from 'payload'
import { describe, expect, it } from 'vitest'
import { Orders } from './Commerce'
import { Pages, Posts } from './Content'

function accessResult(access: unknown, user: unknown): unknown {
  if (typeof access !== 'function') return access
  return access({ req: { user } } as Parameters<Access>[0])
}

describe('sensitive collection access', () => {
  const collections = [Orders, Pages, Posts]

  it('restricts every version history to staff', () => {
    const customer = { id: 1, collection: 'customers' }
    const editor = { id: 2, collection: 'users', role: 'editor' }
    const admin = { id: 3, collection: 'users', role: 'admin' }

    for (const collection of collections) {
      expect(accessResult(collection.access?.readVersions, null), collection.slug).toBe(false)
      expect(accessResult(collection.access?.readVersions, customer), collection.slug).toBe(false)
      expect(accessResult(collection.access?.readVersions, editor), collection.slug).toBe(true)
      expect(accessResult(collection.access?.readVersions, admin), collection.slug).toBe(true)
    }
  })

  it('does not expose generic order updates or deletes', () => {
    expect(accessResult(Orders.access?.update, { id: 2, collection: 'users', role: 'admin' })).toBe(false)
    expect(accessResult(Orders.access?.delete, { id: 2, collection: 'users', role: 'admin' })).toBe(false)
  })
})
