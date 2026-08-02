import { searchStorefrontProducts } from '@/lib/storefront-products'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { getClientIp } from '@/lib/request-security'

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get('q')?.trim() ?? ''
  if (query.length < 2) {
    return Response.json({ products: [] }, { headers: { 'cache-control': 'no-store' } })
  }

  const limit = checkRateLimit(`search:${getClientIp(request.headers)}`, 60, 60_000)
  if (!limit.allowed) return rateLimitResponse(limit)

  const products = await searchStorefrontProducts(query)
  return Response.json({ products }, { headers: { 'cache-control': 'no-store' } })
}
