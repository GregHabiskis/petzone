import { searchStorefrontProducts } from '@/lib/storefront-products'
import { logPayloadDiagnostic } from '@/lib/payload-diagnostics'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { getClientIp } from '@/lib/request-security'

export async function GET(request: Request) {
  const requestId = crypto.randomUUID()
  const query = new URL(request.url).searchParams.get('q')?.trim() ?? ''
  if (query.length < 2) {
    return Response.json({ products: [] }, { headers: { 'cache-control': 'no-store' } })
  }

  const limit = checkRateLimit(`search:${getClientIp(request.headers)}`, 60, 60_000)
  if (!limit.allowed) return rateLimitResponse(limit)

  try {
    const products = await searchStorefrontProducts(query)
    return Response.json({ products }, { headers: { 'cache-control': 'no-store', 'x-request-id': requestId } })
  } catch (error) {
    logPayloadDiagnostic({
      event: 'payload-query-failed',
      operation: 'storefront-product-search',
      caller: 'GET /api/store/search',
      route: '/api/store/search',
      requestId,
    }, error)
    return Response.json(
      { error: 'Search is temporarily unavailable. Please try again.', requestId },
      { status: 503, headers: { 'cache-control': 'no-store', 'x-request-id': requestId } },
    )
  }
}
