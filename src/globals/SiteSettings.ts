import type { GlobalConfig, TextFieldSingleValidation } from 'payload'
import { validateFooterURL } from '@/lib/metadata'
import { invalidateSiteSettingsPublicCache } from '@/lib/public-cache-hooks'
import { normalizeGA4ID, normalizeGTMID, normalizeMetaPixelID } from '@/lib/tracking'

const trackingField = (
  name: 'ga4MeasurementId' | 'metaPixelId' | 'googleTagManagerId',
  label: string,
  description: string,
  normalize: (value: string | null | undefined) => string | undefined,
  enabledField?: 'enableGoogleAnalytics' | 'enableMetaPixel',
) => ({
  name,
  type: 'text' as const,
  label,
  admin: {
    description,
    ...(enabledField ? {
      condition: (_data: Record<string, unknown>, siblingData: Record<string, unknown>) => Boolean(siblingData[enabledField]),
    } : {}),
  },
  validate: ((value: string | null | undefined, { siblingData }: { siblingData: unknown }) => {
    const data = siblingData && typeof siblingData === 'object' ? siblingData as Record<string, unknown> : {}
    const enabled = enabledField ? Boolean(data[enabledField]) : true
    if (enabledField && !enabled) return true
    if (!value) return enabledField ? `${label} is required when this integration is enabled.` : true
    return normalize(value) ? true : `Paste a valid ${label} ID or a URL/snippet containing it.`
  }) satisfies TextFieldSingleValidation,
})

export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  hooks: { afterChange: [invalidateSiteSettingsPublicCache] },
  access: {
    read: () => true,
    update: ({ req: { user } }) => Boolean(
      user?.collection === 'users' && ['admin', 'editor'].includes(String(user.role)),
    ),
  },
  fields: [
    { name: 'announcement', type: 'text' },
    { name: 'logo', type: 'relationship', relationTo: 'media' },
    {
      name: 'contact',
      type: 'group',
      fields: [
        { name: 'phone', type: 'text' },
        { name: 'email', type: 'email' },
        { name: 'whatsapp', type: 'text' },
        { name: 'address', type: 'textarea' },
      ],
    },
    {
      name: 'navigation',
      type: 'array',
      admin: { hidden: true, description: 'Historical field only. The locked primary menu is code-owned.' },
      fields: [
        { name: 'label', type: 'text', required: true },
        { name: 'url', type: 'text', required: true },
      ],
    },
    { name: 'footer', type: 'richText' },
    {
      name: 'footerSettings',
      type: 'group',
      admin: { description: 'English footer presentation. Primary navigation remains code-owned.' },
      fields: [
        { name: 'tagline', type: 'textarea' },
        {
          name: 'columns',
          type: 'array',
          maxRows: 4,
          fields: [
            { name: 'heading', type: 'text', required: true },
            {
              name: 'links',
              type: 'array',
              maxRows: 10,
              fields: [
                { name: 'label', type: 'text', required: true },
                { name: 'url', type: 'text', required: true, validate: validateFooterURL },
              ],
            },
          ],
        },
        { name: 'copyright', type: 'text' },
      ],
    },
    {
      name: 'uiCopy',
      type: 'group',
      admin: { description: 'Allowlisted presentation labels only. Menu, authentication, pricing, payment, and order copy are code-owned.' },
      fields: [
        { name: 'goToTopLabel', type: 'text' },
        { name: 'whatsappLabel', type: 'text' },
        { name: 'analyticsAcceptLabel', type: 'text' },
        { name: 'analyticsDeclineLabel', type: 'text' },
      ],
    },
    {
      name: 'analytics',
      type: 'group',
      admin: { description: 'Tracking loads only after visitor consent. When GTM is set, configure GA4 and Meta inside GTM to avoid duplicate events.' },
      fields: [
        {
          name: 'enableGoogleAnalytics',
          type: 'checkbox' as const,
          label: 'Enable Google Analytics',
          defaultValue: false,
          admin: { description: 'Loads direct GA4 tracking only after analytics consent. Keep disabled when GA4 is managed inside GTM.' },
        },
        trackingField('ga4MeasurementId', 'GA4 Measurement ID', 'Enter the GA4 Measurement ID, for example G-XXXXXXXXXX. Existing URL/snippet values are also normalized safely.', normalizeGA4ID, 'enableGoogleAnalytics'),
        {
          name: 'enableMetaPixel',
          type: 'checkbox' as const,
          label: 'Enable Meta Pixel',
          defaultValue: false,
          admin: { description: 'Loads direct Meta Pixel tracking only after analytics consent. Keep disabled when Meta is managed inside GTM.' },
        },
        trackingField('metaPixelId', 'Meta Pixel ID', 'Enter the numeric Meta Pixel ID, for example 123456789012345. Existing URL/snippet values are also normalized safely.', normalizeMetaPixelID, 'enableMetaPixel'),
        trackingField('googleTagManagerId', 'Google Tag Manager ID', 'Optional. Paste a GTM- ID or GTM URL/snippet.', normalizeGTMID),
        { name: 'consentText', type: 'textarea' },
      ],
    },
    {
      name: 'defaultSeo',
      type: 'group',
      fields: [
        { name: 'title', type: 'text' },
        { name: 'description', type: 'textarea' },
        { name: 'image', type: 'relationship', relationTo: 'media' },
      ],
    },
  ],
}
