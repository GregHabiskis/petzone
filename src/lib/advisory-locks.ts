import type { Payload, PayloadRequest } from 'payload'

type TransactionSession = { db: unknown }
type TransactionalAdapter = {
  execute: (args: { drizzle: unknown; raw: string }) => Promise<unknown>
  sessions?: Record<string, TransactionSession>
}

function sqlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`
}

function transactionalAdapter(payload: Payload): TransactionalAdapter {
  return payload.db as unknown as TransactionalAdapter
}

async function transactionDatabase(payload: Payload, req: PayloadRequest): Promise<TransactionalAdapter & { transaction: unknown }> {
  const transactionID = req.transactionID ? await req.transactionID : undefined
  if (transactionID == null) throw new Error('An active Payload transaction is required for advisory locks.')

  const adapter = transactionalAdapter(payload)
  const session = adapter.sessions?.[String(transactionID)]
  if (!session) throw new Error('Payload transaction session is unavailable for advisory locks.')
  return { ...adapter, transaction: session.db }
}

/** Acquire all locks on the active Payload transaction in deterministic order. */
export async function acquireAdvisoryLocks(payload: Payload, req: PayloadRequest, keys: string[]): Promise<void> {
  const adapter = await transactionDatabase(payload, req)
  await adapter.execute({ drizzle: adapter.transaction, raw: `set local lock_timeout = '10s'` })

  for (const key of [...new Set(keys)].sort()) {
    const lockName = sqlString(`petzone:${key}`)
    await adapter.execute({
      drizzle: adapter.transaction,
      raw: `select pg_advisory_xact_lock(hashtext(${lockName}))`,
    })
  }
}
