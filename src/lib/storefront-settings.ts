import { cache } from 'react'
import type { SiteSetting } from '@/payload-types'
import { normalizeMediaURL } from './media-url'
import { getPayloadClient } from './payload-client'
import { cachePublicReader, PUBLIC_CACHE_TAGS, PUBLIC_CACHE_TTLS } from './public-cache'
import { normalizeGA4ID, normalizeGTMID, normalizeMetaPixelID } from './tracking'
import { auditPayloadResult } from './egress-audit'
import { logPayloadDiagnostic } from './payload-diagnostics'

export type StorefrontSettings = {
  announcement?: string
  logo?: string
  contact: {
    phone?: string
    email?: string
    whatsapp?: string
  }
  footer?: unknown
  footerSettings?: {
    tagline?: string
    columns: Array<{ heading: string; links: Array<{ label: string; url: string }> }>
    copyright?: string
  }
  uiCopy: {
    goToTopLabel?: string
    whatsappLabel?: string
    analyticsAcceptLabel?: string
    analyticsDeclineLabel?: string
  }
  defaultSeo?: {
    title?: string
    description?: string
    image?: string
  }
  analytics: {
    ga4ID?: string
    gtmID?: string
    metaPixelID?: string
    consentText?: string
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined
}

const SETTINGS_SELECT = {
  announcement: true,
  logo: true,
  contact: { phone: true, email: true, whatsapp: true },
  footer: true,
  footerSettings: {
    tagline: true,
    columns: { heading: true, links: { label: true, url: true } },
    copyright: true,
  },
  uiCopy: true,
  analytics: true,
  defaultSeo: { title: true, description: true, image: true },
} as const
async function readStorefrontSettings(): Promise<StorefrontSettings> {
  const payload = await getPayloadClient('getStorefrontSettings')
  const rawSettings = await auditPayloadResult({
    operation: 'storefront-settings',
    collection: 'site-settings',
    caller: 'getStorefrontSettings',
    depth: 1,
  }, () => payload.findGlobal({
    slug: 'site-settings',
    depth: 1,
    overrideAccess: false,
    select: SETTINGS_SELECT,
  })) as unknown
  if (!isRecord(rawSettings)) {
    logPayloadDiagnostic({ event: 'payload-content-invalid', operation: 'getStorefrontSettings', collection: 'site-settings' }, new Error('Expected a site settings document'))
    return { contact: {}, uiCopy: {}, analytics: {} }
  }

  const settings = rawSettings as unknown as SiteSetting & {
    footerSettings?: {
      tagline?: string | null
      columns?: Array<{ heading: string; links?: Array<{ label: string; url: string }> | null }> | null
      copyright?: string | null
    }
    uiCopy?: {
      goToTopLabel?: string | null
      whatsappLabel?: string | null
      analyticsAcceptLabel?: string | null
      analyticsDeclineLabel?: string | null
    }
  }

  const logo = settings.logo && typeof settings.logo === 'object'
    ? normalizeMediaURL(typeof settings.logo.url === 'string' ? settings.logo.url : undefined)
    : undefined
  const defaultSeoImage = settings.defaultSeo?.image && typeof settings.defaultSeo.image === 'object'
    ? normalizeMediaURL(typeof settings.defaultSeo.image.url === 'string' ? settings.defaultSeo.image.url : undefined)
    : undefined
  const contact = isRecord(settings.contact) ? settings.contact : {}
  const footerSettings = isRecord(settings.footerSettings) ? settings.footerSettings : undefined
  const columns = Array.isArray(footerSettings?.columns)
    ? footerSettings.columns.flatMap((column) => {
        if (!isRecord(column) || typeof column.heading !== 'string') return []
        const links = Array.isArray(column.links)
          ? column.links.flatMap((link) => isRecord(link) && typeof link.label === 'string' && typeof link.url === 'string' ? [{ label: link.label, url: link.url }] : [])
          : []
        return [{ heading: column.heading, links }]
      })
    : []
  const analytics = isRecord(settings.analytics) ? settings.analytics : {}
  const uiCopy = isRecord(settings.uiCopy) ? settings.uiCopy : {}
  const ga4ID = normalizeGA4ID(stringValue(analytics.ga4MeasurementId))
  const metaPixelID = normalizeMetaPixelID(stringValue(analytics.metaPixelId))
  // Keep pre-migration records active during a rolling deploy.
  const ga4Enabled = analytics.enableGoogleAnalytics == null
    ? Boolean(ga4ID)
    : analytics.enableGoogleAnalytics === true
  const metaPixelEnabled = analytics.enableMetaPixel == null
    ? Boolean(metaPixelID)
    : analytics.enableMetaPixel === true

  return {
    ...(stringValue(settings.announcement) ? { announcement: stringValue(settings.announcement) } : {}),
    ...(logo ? { logo } : {}),
    contact: {
      ...(stringValue(contact.phone) ? { phone: stringValue(contact.phone) } : {}),
      ...(stringValue(contact.email) ? { email: stringValue(contact.email) } : {}),
      ...(stringValue(contact.whatsapp) ? { whatsapp: stringValue(contact.whatsapp) } : {}),
    },
    ...(settings.footer ? { footer: settings.footer } : {}),
    ...(footerSettings ? {
      footerSettings: {
        ...(stringValue(footerSettings.tagline) ? { tagline: stringValue(footerSettings.tagline) } : {}),
        columns,
        ...(stringValue(footerSettings.copyright) ? { copyright: stringValue(footerSettings.copyright) } : {}),
      },
    } : {}),
    uiCopy: {
      ...(stringValue(uiCopy.goToTopLabel) ? { goToTopLabel: stringValue(uiCopy.goToTopLabel) } : {}),
      ...(stringValue(uiCopy.whatsappLabel) ? { whatsappLabel: stringValue(uiCopy.whatsappLabel) } : {}),
      ...(stringValue(uiCopy.analyticsAcceptLabel) ? { analyticsAcceptLabel: stringValue(uiCopy.analyticsAcceptLabel) } : {}),
      ...(stringValue(uiCopy.analyticsDeclineLabel) ? { analyticsDeclineLabel: stringValue(uiCopy.analyticsDeclineLabel) } : {}),
    },
    ...(isRecord(settings.defaultSeo) ? {
      defaultSeo: {
        ...(stringValue(settings.defaultSeo.title) ? { title: stringValue(settings.defaultSeo.title) } : {}),
        ...(stringValue(settings.defaultSeo.description) ? { description: stringValue(settings.defaultSeo.description) } : {}),
        ...(defaultSeoImage ? { image: defaultSeoImage } : {}),
      },
    } : {}),
    analytics: {
      ...(ga4Enabled && ga4ID ? { ga4ID } : {}),
      ...(normalizeGTMID(stringValue(analytics.googleTagManagerId)) ? { gtmID: normalizeGTMID(stringValue(analytics.googleTagManagerId)) } : {}),
      ...(metaPixelEnabled && metaPixelID ? { metaPixelID } : {}),
      ...(stringValue(analytics.consentText) ? { consentText: stringValue(analytics.consentText) } : {}),
    },
  }
}

const cachedStorefrontSettings = cachePublicReader('site-settings', readStorefrontSettings, {
  tags: [PUBLIC_CACHE_TAGS.siteSettings],
  revalidate: PUBLIC_CACHE_TTLS.siteSettings,
})

export const getStorefrontSettings = cache(async (): Promise<StorefrontSettings> => cachedStorefrontSettings())
