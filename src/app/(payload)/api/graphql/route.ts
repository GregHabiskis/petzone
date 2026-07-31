import config from '@payload-config'
import { GRAPHQL_POST } from '@payloadcms/next/routes'
import { isBlockedCustomerGraphQLQuery } from '@/lib/payload-api-boundary'

const post = GRAPHQL_POST(config)

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.clone().json()
  } catch {
    return post(request)
  }

  const query = body && typeof body === 'object' && 'query' in body && typeof body.query === 'string'
    ? body.query
    : ''
  if (isBlockedCustomerGraphQLQuery(query)) {
    return Response.json({ errors: [{ message: 'Customer authentication uses the storefront API.' }] }, { status: 404 })
  }
  return post(request)
}
