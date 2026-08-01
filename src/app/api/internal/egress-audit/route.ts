import { getEgressAuditSnapshot, isEgressAuditEnabled, resetEgressAudit } from '@/lib/egress-audit'
import { invalidateAllPublicTags } from '@/lib/public-cache'

function authorized(request: Request): boolean {
  const token = process.env.EGRESS_AUDIT_TOKEN
  return isEgressAuditEnabled() && Boolean(token) && request.headers.get('x-petzone-egress-audit') === token
}

export async function GET(request: Request) {
  if (!authorized(request)) return new Response('Not found', { status: 404 })
  return Response.json(getEgressAuditSnapshot(), { headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  if (!authorized(request)) return new Response('Not found', { status: 404 })
  const contentLength = Number(request.headers.get('content-length') || 0)
  if (contentLength > 1024) return new Response('Request too large', { status: 413 })
  const rawBody = await request.text()
  if (rawBody.length > 1024) return new Response('Request too large', { status: 413 })
  let body: { action?: unknown }
  try {
    body = JSON.parse(rawBody || '{}') as { action?: unknown }
  } catch {
    return new Response('Invalid JSON', { status: 400 })
  }
  resetEgressAudit()
  if (body?.action === 'cold') invalidateAllPublicTags({ expire: 0 })
  return Response.json({ ok: true }, { headers: { 'cache-control': 'no-store' } })
}
