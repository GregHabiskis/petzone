import type { GlobalConfig } from 'payload'

export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  access: {
    read: () => true,
    update: ({ req: { user } }) => Boolean(
      user?.collection === 'users' && ['admin', 'editor'].includes(String(user.role)),
    ),
  },
  fields: [
    { name: 'announcement', type: 'text', localized: true },
    { name: 'logo', type: 'relationship', relationTo: 'media' },
    {
      name: 'contact',
      type: 'group',
      fields: [
        { name: 'phone', type: 'text' },
        { name: 'email', type: 'email' },
        { name: 'whatsapp', type: 'text' },
        { name: 'address', type: 'textarea', localized: true },
      ],
    },
    {
      name: 'navigation',
      type: 'array',
      fields: [
        { name: 'label', type: 'text', localized: true, required: true },
        { name: 'url', type: 'text', required: true },
      ],
    },
    { name: 'footer', type: 'richText', localized: true },
    {
      name: 'analytics',
      type: 'group',
      fields: [
        { name: 'ga4MeasurementId', type: 'text' },
        { name: 'metaPixelId', type: 'text' },
        { name: 'googleTagManagerId', type: 'text' },
        { name: 'consentText', type: 'textarea', localized: true },
      ],
    },
    {
      name: 'defaultSeo',
      type: 'group',
      fields: [
        { name: 'title', type: 'text', localized: true },
        { name: 'description', type: 'textarea', localized: true },
        { name: 'image', type: 'relationship', relationTo: 'media' },
      ],
    },
  ],
}
