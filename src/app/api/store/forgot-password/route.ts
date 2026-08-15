import { z } from 'zod'
import { getPayloadClient } from '@/lib/payload-client'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { getClientIp, isSameSiteRequest, readBoundedJson } from '@/lib/request-security'

const schema = z.object({ email: z.email() })

export async function POST(request: Request) {
  if (!isSameSiteRequest(request)) return Response.json({ error: 'Invalid request origin.' }, { status: 403 })
  const limit = checkRateLimit(`forgot-password:${getClientIp(request.headers)}`, 5, 60 * 60_000)
  if (!limit.allowed) return rateLimitResponse(limit)
  const parsed = schema.safeParse(await readBoundedJson(request))
  if (!parsed.success) return Response.json({ ok: true })
  const payload = await getPayloadClient('store-forgot-password')
  try {
    await payload.forgotPassword({ collection: 'customers', data: { email: parsed.data.email }, overrideAccess: true })
  } catch {
    // Return the same response for unknown accounts and delivery failures.
  }
  return Response.json({ ok: true })
}
