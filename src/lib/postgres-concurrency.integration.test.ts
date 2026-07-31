// @vitest-environment node

import { Pool, type PoolClient } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// This suite is intentionally opt-in and never falls back to DATABASE_URI.
// Point it at a disposable PostgreSQL database with PETZONE_TEST_DATABASE_URI.
const integration = process.env.PETZONE_TEST_DATABASE_URI ? describe : describe.skip

integration('PostgreSQL concurrency invariants', () => {
  let pool: Pool

  beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.PETZONE_TEST_DATABASE_URI, max: 2 })
    await pool.query('select 1')
  })

  afterAll(async () => {
    await pool?.end()
  })

  it('serializes the same product lock and releases it on rollback', async () => {
    const first = await pool.connect()
    const second = await pool.connect()
    const lockSQL = `select pg_advisory_xact_lock(hashtext('petzone:product:integration'))`
    const tryLockSQL = `select pg_try_advisory_xact_lock(hashtext('petzone:product:integration')) as locked`

    try {
      await first.query('begin')
      await first.query(lockSQL)
      await second.query('begin')

      const blocked = await second.query<{ locked: boolean }>(tryLockSQL)
      expect(blocked.rows[0]?.locked).toBe(false)

      await first.query('rollback')
      const released = await second.query<{ locked: boolean }>(tryLockSQL)
      expect(released.rows[0]?.locked).toBe(true)
      await second.query('rollback')
    } finally {
      await releaseClient(first)
      await releaseClient(second)
    }
  })
})

async function releaseClient(client: PoolClient): Promise<void> {
  await client.query('rollback').catch(() => undefined)
  client.release()
}
