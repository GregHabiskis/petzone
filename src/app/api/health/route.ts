import { hasEmailConfiguration } from '@/lib/email-config'
import { ensurePayloadWorker } from '@/lib/payload-client'

export async function GET() {
  const workerReady = await ensurePayloadWorker('health-worker')
  return Response.json(
    {
      status: workerReady ? 'ok' : 'degraded',
      service: 'petzone',
      transactionalEmail: hasEmailConfiguration() ? 'configured' : 'missing-secret',
      payloadJobs: workerReady ? 'initialized' : 'unavailable',
    },
    { status: workerReady ? 200 : 503, headers: { 'cache-control': 'no-store' } },
  )
}
