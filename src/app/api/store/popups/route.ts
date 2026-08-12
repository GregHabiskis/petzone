import { getStorefrontPopup } from '@/lib/storefront-popups'
import { resolvePopupTarget } from '@/lib/popup'
import { logPayloadDiagnostic } from '@/lib/payload-diagnostics'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { getClientIp } from '@/lib/request-security'

export async function GET(request: Request) {
  const requestId = crypto.randomUUID()
  const pathname = new URL(request.url).searchParams.get('path') || '/'
  if (pathname.length > 512 || resolvePopupTarget(pathname).kind === 'excluded') {
    return Response.json({ popup: null }, { headers: { 'cache-control': 'public, max-age=30, stale-while-revalidate=60' } })
  }

  const limit = checkRateLimit(`popups:${getClientIp(request.headers)}`, 120, 60_000)
  if (!limit.allowed) return rateLimitResponse(limit)

  try {
    const popup = await getStorefrontPopup(pathname)
    return Response.json({ popup }, {
      headers: {
        'cache-control': 'public, max-age=30, stale-while-revalidate=60',
        'x-request-id': requestId,
      },
    })
  } catch (error) {
    logPayloadDiagnostic({
      event: 'payload-query-failed',
      operation: 'storefront-popup',
      caller: 'GET /api/store/popups',
      route: '/api/store/popups',
      requestId,
    }, error)
    return Response.json(
      { error: 'Promotions are temporarily unavailable. Please try again.', requestId },
      { status: 503, headers: { 'cache-control': 'no-store', 'x-request-id': requestId } },
    )
  }
}
