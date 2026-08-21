import { cache } from 'react'
import { getPayloadClient } from './payload-client'
import { cachePublicReader, PUBLIC_CACHE_TAGS, PUBLIC_CACHE_TTLS } from './public-cache'
import { sanitizeUnavailableAreas } from './delivery-areas'
import { auditPayloadResult } from './egress-audit'
import { logPayloadDiagnostic } from './payload-diagnostics'

export type StorefrontShipping = {
  deliveryUnavailableAreas: string[]
}

async function readStorefrontShipping(): Promise<StorefrontShipping> {
  const payload = await getPayloadClient('getStorefrontShipping')
  const raw = (await auditPayloadResult(
    {
      operation: 'storefront-shipping',
      collection: 'shipping',
      caller: 'getStorefrontShipping',
      depth: 0,
    },
    () =>
      payload.findGlobal({
        slug: 'shipping',
        depth: 0,
        overrideAccess: false,
        select: {
          deliveryUnavailableAreas: { area: true },
        },
      } as never),
  )) as unknown

  if (!raw || typeof raw !== 'object') {
    logPayloadDiagnostic(
      { event: 'payload-content-invalid', operation: 'getStorefrontShipping', collection: 'shipping' },
      new Error('Expected a shipping global document'),
    )
    return { deliveryUnavailableAreas: [] }
  }

  const areas = sanitizeUnavailableAreas(
    (raw as { deliveryUnavailableAreas?: unknown }).deliveryUnavailableAreas,
  )
  return { deliveryUnavailableAreas: areas }
}

const cachedStorefrontShipping = cachePublicReader('shipping', readStorefrontShipping, {
  tags: [PUBLIC_CACHE_TAGS.shipping],
  revalidate: PUBLIC_CACHE_TTLS.shipping,
})

export const getStorefrontShipping = cache(async (): Promise<StorefrontShipping> => cachedStorefrontShipping())
