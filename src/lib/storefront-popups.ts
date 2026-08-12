import type { Where } from 'payload'
import { normalizeMediaURL } from './media-url'
import {
  isPopupCurrentlyEligible,
  isPopupDuration,
  normalizePopupPath,
  resolvePopupTarget,
  selectHighestPriorityPopup,
  validatePopupDestination,
  type PopupDisplayLocation,
} from './popup'
import { cachePublicReader, PUBLIC_CACHE_TAGS } from './public-cache'
import { auditPayloadResult } from './egress-audit'
import { getPayloadClient } from './payload-client'

export type StorefrontPopup = {
  id: string
  image: {
    url: string
    alt: string
    width?: number
    height?: number
  }
  destinationURL?: string
  openLinkIn: 'same_tab' | 'new_tab'
}

type PopupDocument = {
  id: number | string
  active?: boolean | null
  displayLocation?: string | null
  product?: number | string | { id?: number | string } | null
  startAt?: string | null
  durationType?: string | null
  expiresAt?: string | null
  priority?: number | null
  createdAt?: string | null
  image?: {
    id?: number | string
    url?: string | null
    alt?: string | null
    width?: number | null
    height?: number | null
  } | number | null
  destinationURL?: string | null
  openLinkIn?: 'same_tab' | 'new_tab' | null
}

function isAllowedPopupImageURL(value: string): boolean {
  if (value.startsWith('/api/popup-media/')) return true
  try {
    const url = new URL(value)
    const allowedHosts = new Set(['petzone.com.bd', 'www.petzone.com.bd', 'localhost', '127.0.0.1'])
    const configuredStorage = process.env.SUPABASE_S3_ENDPOINT
    if (configuredStorage) allowedHosts.add(new URL(configuredStorage).hostname)
    return allowedHosts.has(url.hostname) || url.hostname.endsWith('.supabase.co')
  } catch {
    return false
  }
}

function popupWhere(locations: PopupDisplayLocation[], productIDValue: string | undefined, now: string): Where {
  const targetMatches: Where[] = []
  if (locations.includes('global')) targetMatches.push({ displayLocation: { equals: 'global' } })
  if (productIDValue && locations.includes('product')) {
    targetMatches.push({ and: [{ displayLocation: { equals: 'product' } }, { product: { equals: productIDValue } }] })
  }
  for (const location of locations.filter((value) => value !== 'global' && value !== 'product')) {
    targetMatches.push({ displayLocation: { equals: location } })
  }

  return {
    and: [
      { active: { equals: true } },
      { startAt: { less_than_equal: now } },
      { or: [{ durationType: { equals: 'permanent' } }, { expiresAt: { greater_than: now } }] },
      { or: targetMatches },
    ],
  }
}

export function mapStorefrontPopup(document: PopupDocument): StorefrontPopup | undefined {
  if (!document.image || typeof document.image !== 'object') return undefined
  const url = normalizeMediaURL(document.image.url)
  if (!url || !isAllowedPopupImageURL(url)) return undefined
  return {
    id: String(document.id),
    image: {
      url,
      alt: typeof document.image.alt === 'string' ? document.image.alt : 'Pet Zone promotion',
      ...(typeof document.image.width === 'number' ? { width: document.image.width } : {}),
      ...(typeof document.image.height === 'number' ? { height: document.image.height } : {}),
    },
    ...(typeof document.destinationURL === 'string' && validatePopupDestination(document.destinationURL) === true
      ? { destinationURL: document.destinationURL }
      : {}),
    openLinkIn: document.openLinkIn === 'new_tab' ? 'new_tab' : 'same_tab',
  }
}

async function readStorefrontPopup(pathname: string): Promise<StorefrontPopup | null> {
  const target = resolvePopupTarget(pathname)
  if (target.kind === 'excluded') return null

  const payload = await getPayloadClient(`getStorefrontPopup:${pathname}`)
  let selectedProductID: string | undefined
  if (target.productSlug) {
    const productResult = await auditPayloadResult({
      operation: 'storefront-popup-product',
      collection: 'products',
      caller: 'getStorefrontPopup',
      depth: 0,
      limit: 1,
    }, () => payload.find({
      collection: 'products',
      where: { and: [{ slug: { equals: target.productSlug } }, { status: { equals: 'active' } }] },
      depth: 0,
      limit: 1,
      pagination: false,
      overrideAccess: false,
      select: { slug: true },
    }))
    selectedProductID = productResult.docs[0] ? String(productResult.docs[0].id) : undefined
    if (!selectedProductID) return null
  }

  const now = new Date().toISOString()
  const result = await auditPayloadResult({
    operation: 'storefront-popup',
    collection: 'popups',
    caller: 'getStorefrontPopup',
    depth: 1,
    limit: 20,
  }, () => payload.find({
    collection: 'popups',
    where: popupWhere(target.locations, selectedProductID, now),
    depth: 1,
    limit: 20,
    pagination: false,
    sort: ['-priority', '-createdAt', 'id'],
    overrideAccess: true,
    select: {
      active: true,
      displayLocation: true,
      product: true,
      startAt: true,
      durationType: true,
      expiresAt: true,
      priority: true,
      createdAt: true,
      image: true,
      destinationURL: true,
      openLinkIn: true,
    },
  }))

  const eligible = result.docs
    .filter((document) => {
      const popup = document as PopupDocument
      return isPopupDuration(popup.durationType) && isPopupCurrentlyEligible({
        active: Boolean(popup.active),
        startAt: popup.startAt,
        durationType: popup.durationType,
        expiresAt: popup.expiresAt,
      })
    })
    .map((document) => ({ document: document as PopupDocument, popup: mapStorefrontPopup(document as PopupDocument) }))
    .filter((entry): entry is { document: PopupDocument; popup: StorefrontPopup } => Boolean(entry.popup))
  const winning = selectHighestPriorityPopup(eligible.map((entry) => entry.document))
  return eligible.find((entry) => String(entry.document.id) === String(winning?.id))?.popup ?? null
}

const cachedStorefrontPopup = cachePublicReader('popup-by-path', readStorefrontPopup, {
  tags: [PUBLIC_CACHE_TAGS.popups],
  revalidate: 30,
})

export async function getStorefrontPopup(pathname: string): Promise<StorefrontPopup | null> {
  return cachedStorefrontPopup(normalizePopupPath(pathname.slice(0, 512)))
}
