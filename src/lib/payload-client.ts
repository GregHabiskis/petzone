import type { Payload } from 'payload'
import { logPayloadDiagnostic } from './payload-diagnostics'

let payloadPromise: Promise<Payload> | undefined
let workerPromise: Promise<Payload> | undefined

async function initializePayload(cron: boolean): Promise<Payload> {
  const [{ getPayload }, { default: config }] = await Promise.all([
    import('payload'),
    import('@payload-config'),
  ])
  return getPayload({ config, cron })
}

/**
 * Payload initialization is process-local. The promise is shared only for
 * initialization; individual collection queries remain independent.
 */
export function getPayloadClient(operation = 'unknown'): Promise<Payload> {
  // Unit tests provide per-test Payload mocks and must not share state.
  if (process.env.NODE_ENV === 'test') return initializePayload(false)
  if (payloadPromise) return payloadPromise

  let initialization: Promise<Payload>
  try {
    initialization = initializePayload(false)
  } catch (error) {
    logPayloadDiagnostic({ event: 'payload-initialization-failed', operation }, error)
    throw error
  }

  const tracked = initialization.catch((error) => {
    if (payloadPromise === tracked) payloadPromise = undefined
    logPayloadDiagnostic({ event: 'payload-initialization-failed', operation }, error)
    throw error
  })
  payloadPromise = tracked
  return tracked
}

/** Initialize Payload's process-local cron runner without leaking startup errors. */
export async function ensurePayloadWorker(operation = 'payload-worker'): Promise<boolean> {
  if (!workerPromise) {
    const initialization = initializePayload(true)
    const tracked = initialization.catch((error) => {
      if (workerPromise === tracked) workerPromise = undefined
      logPayloadDiagnostic({ event: 'payload-initialization-failed', operation }, error)
      throw error
    })
    workerPromise = tracked
  }
  try {
    await workerPromise
    return true
  } catch {
    // The tracked worker promise logs a sanitized diagnostic and resets for retry.
    return false
  }
}
