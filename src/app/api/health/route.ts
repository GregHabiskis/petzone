import { hasEmailConfiguration } from '@/lib/email-config'
import { getPayloadClient } from '@/lib/payload-client'

export async function GET() {
  let payloadReady = true
  try {
    await getPayloadClient('health-readiness')
  } catch {
    payloadReady = false
  }
  return Response.json(
    {
      status: payloadReady ? 'ok' : 'degraded',
      service: 'petzone',
      transactionalEmail: hasEmailConfiguration() ? 'configured' : 'missing-secret',
      payloadJobs: payloadReady ? 'configured' : 'unavailable',
    },
    { status: payloadReady ? 200 : 503, headers: { 'cache-control': 'no-store' } },
  )
}
