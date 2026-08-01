import type { GlobalConfig } from 'payload'
import { validateFooterURL } from '@/lib/metadata'
import { invalidateSiteSettingsPublicCache } from '@/lib/public-cache-hooks'
import { normalizeGA4ID, normalizeGTMID, normalizeMetaPixelID } from '@/lib/tracking'

const trackingField = (
  name: 'ga4MeasurementId' | 'metaPixelId' | 'googleTagManagerId',
  label: string,
  description: string,
  normalize: (value: string | null | undefined) => string | undefined,
) => ({
  name,
  type: 'text' as const,
  label,
  admin: { description },
  validate: (value: string | null | undefined) => !value || normalize(value)
    ? true
    : `Paste a valid ${label} ID or a URL/snippet containing it.`,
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
        trackingField('ga4MeasurementId', 'GA4 Measurement ID', 'Paste a G- ID or the GA4 tracking URL/snippet.', normalizeGA4ID),
        trackingField('metaPixelId', 'Meta Pixel ID', 'Paste the numeric Pixel ID or a Meta tracking URL/snippet.', normalizeMetaPixelID),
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
