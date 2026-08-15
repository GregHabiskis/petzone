/**
 * Payload's autoRun is process-local. Initialize it at standalone server boot
 * so recovery does not depend on a storefront page being requested first.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'edge' || process.env.NEXT_PHASE === 'phase-production-build') return

  const { ensurePayloadWorker } = await import('./lib/payload-client')
  await ensurePayloadWorker('instrumentation-worker')
}
