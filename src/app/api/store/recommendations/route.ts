import { getStorefrontCartRecommendationCandidates } from '@/lib/storefront-products'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { getClientIp } from '@/lib/request-security'

export async function GET(request: Request) {
  const ids = new URL(request.url).searchParams.getAll('id')
  const limit = checkRateLimit(`recommendations:${getClientIp(request.headers)}`, 30, 60_000)
  if (!limit.allowed) return rateLimitResponse(limit)

  const products = await getStorefrontCartRecommendationCandidates(ids)
  return Response.json({ products }, { headers: { 'cache-control': 'no-store' } })
}
