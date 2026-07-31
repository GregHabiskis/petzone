import config from '@payload-config'
import { REST_DELETE, REST_GET, REST_OPTIONS, REST_PATCH, REST_POST, REST_PUT } from '@payloadcms/next/routes'
import { isBlockedCustomerRESTPath } from '@/lib/payload-api-boundary'

const get = REST_GET(config)
const post = REST_POST(config)
const del = REST_DELETE(config)
const patch = REST_PATCH(config)
const put = REST_PUT(config)
const options = REST_OPTIONS(config)

type RESTArgs = Parameters<typeof get>[1]

async function handleREST(
  handler: (request: Request, args: RESTArgs) => Promise<Response>,
  request: Request,
  args: RESTArgs,
): Promise<Response> {
  const params = await args.params
  if (isBlockedCustomerRESTPath(params.slug)) {
    return Response.json({ error: 'Customer authentication and mutations use the storefront API.' }, { status: 404 })
  }
  return handler(request, { params: Promise.resolve(params) })
}

export function GET(request: Request, args: RESTArgs) {
  return handleREST(get, request, args)
}

export function POST(request: Request, args: RESTArgs) {
  return handleREST(post, request, args)
}

export function DELETE(request: Request, args: RESTArgs) {
  return handleREST(del, request, args)
}

export function PATCH(request: Request, args: RESTArgs) {
  return handleREST(patch, request, args)
}

export function PUT(request: Request, args: RESTArgs) {
  return handleREST(put, request, args)
}

export function OPTIONS(request: Request, args: RESTArgs) {
  return handleREST(options, request, args)
}
