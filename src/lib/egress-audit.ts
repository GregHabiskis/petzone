import { logPayloadDiagnostic } from './payload-diagnostics'

export type EgressAuditCacheStatus = 'uncached' | 'cached' | 'unknown'

export type EgressAuditMeta = {
  operation: string
  collection: string
  caller: string
  route?: string
  depth?: number
  limit?: number
  cacheStatus?: EgressAuditCacheStatus
}

export type EgressAuditEvent = EgressAuditMeta & {
  documents: number
  serializedApplicationResultBytes: number
  durationMs: number
}

export type EgressAuditOperation = EgressAuditEvent & {
  calls: number
  totalDocuments: number
  totalSerializedApplicationResultBytes: number
}

export type EgressAuditSnapshot = {
  enabled: boolean
  totalOperations: number
  totalDocuments: number
  totalSerializedApplicationResultBytes: number
  largestResult: EgressAuditEvent | null
  operations: EgressAuditOperation[]
}

const DEFAULT_MAX_EVENTS = 2_000
type EgressAuditGlobal = typeof globalThis & {
  __petzoneEgressAuditStore?: { events: EgressAuditEvent[] }
}

const auditGlobal = globalThis as EgressAuditGlobal
const store = auditGlobal.__petzoneEgressAuditStore ?? (auditGlobal.__petzoneEgressAuditStore = { events: [] })

function maxEvents(): number {
  const configured = Number(process.env.EGRESS_AUDIT_MAX_EVENTS)
  return Number.isInteger(configured) && configured > 0 ? Math.min(configured, 10_000) : DEFAULT_MAX_EVENTS
}

export function isEgressAuditEnabled(): boolean {
  return process.env.EGRESS_AUDIT === '1'
}

function documentCount(result: unknown): number {
  if (Array.isArray(result)) return result.length
  if (!result || typeof result !== 'object') return 0
  const docs = (result as { docs?: unknown }).docs
  return Array.isArray(docs) ? docs.length : 1
}

function serializedResultBytes(result: unknown): number {
  // This is an application-level metric. It is deliberately not presented as
  // PostgreSQL protocol bytes or exact Shared Pooler Egress.
  return Buffer.byteLength(JSON.stringify(result) ?? '')
}

function record(event: EgressAuditEvent): void {
  store.events.push(event)
  if (store.events.length > maxEvents()) store.events.splice(0, store.events.length - maxEvents())

  // Keep the event safe for logs: no documents, query parameters, cookies, or
  // user data are included.
  console.info(JSON.stringify(event))
}

export async function auditPayloadResult<T>(meta: EgressAuditMeta, operation: () => Promise<T>): Promise<T> {
  const started = performance.now()
  try {
    const result = await operation()
    if (isEgressAuditEnabled()) {
      record({
        ...meta,
        cacheStatus: meta.cacheStatus ?? 'uncached',
        documents: documentCount(result),
        serializedApplicationResultBytes: serializedResultBytes(result),
        durationMs: Math.max(0, Math.round((performance.now() - started) * 100) / 100),
      })
    }
    return result
  } catch (error) {
    logPayloadDiagnostic({ event: 'payload-query-failed', ...meta }, error)
    throw error
  }
}

export function resetEgressAudit(): void {
  store.events.length = 0
}

export function getEgressAuditSnapshot(): EgressAuditSnapshot {
  const operations = new Map<string, EgressAuditOperation>()
  let largestResult: EgressAuditEvent | null = null

  for (const event of store.events) {
    if (!largestResult || event.serializedApplicationResultBytes > largestResult.serializedApplicationResultBytes) {
      largestResult = event
    }

    const key = [event.operation, event.collection, event.caller, event.route ?? '', event.depth ?? '', event.limit ?? ''].join('|')
    const existing = operations.get(key)
    if (existing) {
      existing.calls += 1
      existing.totalDocuments += event.documents
      existing.totalSerializedApplicationResultBytes += event.serializedApplicationResultBytes
      existing.durationMs = Math.round((existing.durationMs + event.durationMs) * 100) / 100
      continue
    }

    operations.set(key, {
      ...event,
      calls: 1,
      totalDocuments: event.documents,
      totalSerializedApplicationResultBytes: event.serializedApplicationResultBytes,
    })
  }

  return {
    enabled: isEgressAuditEnabled(),
    totalOperations: store.events.length,
    totalDocuments: store.events.reduce((total, event) => total + event.documents, 0),
    totalSerializedApplicationResultBytes: store.events.reduce((total, event) => total + event.serializedApplicationResultBytes, 0),
    largestResult,
    operations: [...operations.values()].sort((a, b) => b.totalSerializedApplicationResultBytes - a.totalSerializedApplicationResultBytes),
  }
}
