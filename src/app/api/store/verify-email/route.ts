import { z } from 'zod'
import { getPayloadClient } from '@/lib/payload-client'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { getClientIp, isSameSiteRequest, readBoundedJson } from '@/lib/request-security'

const schema = z.object({ token: z.string().min(20).max(200) })

export async function POST(request: Request) {
  if (!isSameSiteRequest(request)) return Response.json({ error: 'Invalid request origin.' }, { status: 403 })
  const limit = checkRateLimit(`verify-email:${getClientIp(request.headers)}`, 10, 60 * 60_000)
  if (!limit.allowed) return rateLimitResponse(limit)
  const parsed = schema.safeParse(await readBoundedJson(request))
  if (!parsed.success) return Response.json({ error: 'The verification link is invalid or expired.' }, { status: 400 })
  const payload = await getPayloadClient('store-verify-email')
  try {
    await payload.verifyEmail({ collection: 'customers', token: parsed.data.token })
    return Response.json({ ok: true })
  } catch {
    return Response.json({ error: 'The verification link is invalid or expired.' }, { status: 400 })
  }
}
