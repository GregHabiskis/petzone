import { z } from 'zod'
import { buildCustomerSessionCookie } from '@/lib/customer-session'
import { getPayloadClient } from '@/lib/payload-client'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { getClientIp, isSameSiteRequest, readBoundedJson } from '@/lib/request-security'

const schema = z.object({ token: z.string().min(20).max(200), password: z.string().min(8).max(128) })

export async function POST(request: Request) {
  if (!isSameSiteRequest(request)) return Response.json({ error: 'Invalid request origin.' }, { status: 403 })
  const limit = checkRateLimit(`reset-password:${getClientIp(request.headers)}`, 5, 60 * 60_000)
  if (!limit.allowed) return rateLimitResponse(limit)
  const parsed = schema.safeParse(await readBoundedJson(request))
  if (!parsed.success) return Response.json({ error: 'The reset link is invalid or expired.' }, { status: 400 })
  const payload = await getPayloadClient('store-reset-password')
  try {
    const result = await payload.resetPassword({ collection: 'customers', data: parsed.data, overrideAccess: true })
    const canStartSession = result.user._verified === true
    return Response.json({ ok: true, authenticated: canStartSession }, { headers: result.token && canStartSession ? { 'Set-Cookie': buildCustomerSessionCookie(result.token) } : undefined })
  } catch {
    return Response.json({ error: 'The reset link is invalid or expired.' }, { status: 400 })
  }
}
