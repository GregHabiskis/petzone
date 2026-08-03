import type { Payload } from 'payload'
import { logPayloadDiagnostic } from './payload-diagnostics'

let payloadPromise: Promise<Payload> | undefined

async function initializePayload(): Promise<Payload> {
  const [{ getPayload }, { default: config }] = await Promise.all([
    import('payload'),
    import('@payload-config'),
  ])
  return getPayload({ config })
}

/**
 * Payload initialization is process-local. The promise is shared only for
 * initialization; individual collection queries remain independent.
 */
export function getPayloadClient(operation = 'unknown'): Promise<Payload> {
  // Unit tests provide per-test Payload mocks and must not share state.
  if (process.env.NODE_ENV === 'test') return initializePayload()
  if (payloadPromise) return payloadPromise

  let initialization: Promise<Payload>
  try {
    initialization = initializePayload()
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
