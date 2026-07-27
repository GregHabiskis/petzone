import { cache } from 'react'
import type { SiteSetting } from '@/payload-types'
import { normalizeMediaURL } from './media-url'
import { normalizeGA4ID, normalizeGTMID, normalizeMetaPixelID } from './tracking'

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

export const getStorefrontSettings = cache(async (): Promise<StorefrontSettings> => {
  const [{ getPayload }, { default: config }] = await Promise.all([
    import('payload'),
    import('@payload-config'),
  ])
  const payload = await getPayload({ config })
  const settings = await payload.findGlobal({
    slug: 'site-settings',
    depth: 1,
    overrideAccess: false,
  }) as SiteSetting & {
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

  const logo = settings.logo && typeof settings.logo === 'object' ? normalizeMediaURL(settings.logo.url) : undefined
  const defaultSeoImage = settings.defaultSeo?.image && typeof settings.defaultSeo.image === 'object'
    ? normalizeMediaURL(settings.defaultSeo.image.url)
    : undefined

  return {
    ...(settings.announcement ? { announcement: settings.announcement } : {}),
    ...(logo ? { logo } : {}),
    contact: {
      ...(settings.contact?.phone ? { phone: settings.contact.phone } : {}),
      ...(settings.contact?.email ? { email: settings.contact.email } : {}),
      ...(settings.contact?.whatsapp ? { whatsapp: settings.contact.whatsapp } : {}),
    },
    ...(settings.footer ? { footer: settings.footer } : {}),
    ...(settings.footerSettings ? {
      footerSettings: {
        ...(settings.footerSettings.tagline ? { tagline: settings.footerSettings.tagline } : {}),
        columns: (settings.footerSettings.columns ?? []).map((column) => ({
          heading: column.heading,
          links: column.links ?? [],
        })),
        ...(settings.footerSettings.copyright ? { copyright: settings.footerSettings.copyright } : {}),
      },
    } : {}),
    uiCopy: {
      ...(settings.uiCopy?.goToTopLabel ? { goToTopLabel: settings.uiCopy.goToTopLabel } : {}),
      ...(settings.uiCopy?.whatsappLabel ? { whatsappLabel: settings.uiCopy.whatsappLabel } : {}),
      ...(settings.uiCopy?.analyticsAcceptLabel ? { analyticsAcceptLabel: settings.uiCopy.analyticsAcceptLabel } : {}),
      ...(settings.uiCopy?.analyticsDeclineLabel ? { analyticsDeclineLabel: settings.uiCopy.analyticsDeclineLabel } : {}),
    },
    ...(settings.defaultSeo ? {
      defaultSeo: {
        ...(settings.defaultSeo.title ? { title: settings.defaultSeo.title } : {}),
        ...(settings.defaultSeo.description ? { description: settings.defaultSeo.description } : {}),
        ...(defaultSeoImage ? { image: defaultSeoImage } : {}),
      },
    } : {}),
    analytics: {
      ...(normalizeGA4ID(settings.analytics?.ga4MeasurementId) ? { ga4ID: normalizeGA4ID(settings.analytics?.ga4MeasurementId) } : {}),
      ...(normalizeGTMID(settings.analytics?.googleTagManagerId) ? { gtmID: normalizeGTMID(settings.analytics?.googleTagManagerId) } : {}),
      ...(normalizeMetaPixelID(settings.analytics?.metaPixelId) ? { metaPixelID: normalizeMetaPixelID(settings.analytics?.metaPixelId) } : {}),
      ...(settings.analytics?.consentText ? { consentText: settings.analytics.consentText } : {}),
    },
  }
})
