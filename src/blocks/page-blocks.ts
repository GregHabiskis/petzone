import type { Block, Field } from 'payload'

export const APPLICATION_SLOTS = [
  'shopCatalog',
  'brandDirectory',
  'blogArchive',
  'cart',
  'checkout',
  'account',
  'orderHistory',
  'orderTracking',
  'registration',
  'vetAppointment',
] as const

export type ApplicationSlot = typeof APPLICATION_SLOTS[number]

const PAGE_SLOT: Record<string, ApplicationSlot> = {
  shop: 'shopCatalog',
  brands: 'brandDirectory',
  blog: 'blogArchive',
  cart: 'cart',
  checkout: 'checkout',
  account: 'account',
  orders: 'orderHistory',
  'track-order': 'orderTracking',
  register: 'registration',
  'vet-care': 'vetAppointment',
}

export function validateCMSHref(value: string | null | undefined): true | string {
  const href = value?.trim()
  if (!href) return 'Link destination is required.'
  if (href.startsWith('/') && !href.startsWith('//')) return true
  if (href.startsWith('//')) return 'Use an internal path beginning with one slash, not a protocol-relative URL.'
  if (href.startsWith('#') && /^#[A-Za-z][\w:.-]*$/.test(href)) return true
  try {
    if (new URL(href).protocol === 'https:') return true
  } catch {
    return 'Link destination must be an internal path, page anchor, or HTTPS URL.'
  }
  return 'Link destination must be an internal path, page anchor, or HTTPS URL.'
}

export type LayoutValue = { blockType?: string; slot?: string }[] | null | undefined

export function validatePageLayout(value: LayoutValue, slug?: string): true | string {
  const slots = (value ?? []).filter((block) => block.blockType === 'applicationSlot').map((block) => block.slot)
  if (new Set(slots).size !== slots.length) return 'Each application slot may only appear once on a page.'
  if (!slug) return true
  const allowed = slug ? PAGE_SLOT[slug] : undefined
  const invalid = slots.find((slot) => slot !== allowed)
  return invalid ? `The ${invalid} application slot is not allowed on the ${slug || 'current'} page.` : true
}

function actionsField(maxRows = 2): Field {
  return {
    name: 'actions',
    type: 'array',
    maxRows,
    fields: [
      { name: 'label', type: 'text', localized: true, required: true },
      { name: 'href', type: 'text', required: true, validate: validateCMSHref },
      { name: 'style', type: 'select', options: ['primary', 'secondary'], defaultValue: 'primary', required: true },
    ],
  }
}

const RichTextBlock: Block = {
  slug: 'richText',
  interfaceName: 'PageRichTextBlock',
  fields: [
    { name: 'content', type: 'richText', localized: true, required: true },
    { name: 'width', type: 'select', options: ['narrow', 'wide'], defaultValue: 'narrow', required: true },
  ],
}

const MediaTextBlock: Block = {
  slug: 'mediaText',
  interfaceName: 'PageMediaTextBlock',
  fields: [
    { name: 'eyebrow', type: 'text', localized: true },
    { name: 'heading', type: 'text', localized: true, required: true },
    { name: 'content', type: 'richText', localized: true },
    { name: 'media', type: 'relationship', relationTo: 'media', required: true },
    { name: 'mediaPosition', type: 'select', options: ['left', 'right'], defaultValue: 'left', required: true },
    actionsField(),
  ],
}

const CTABlock: Block = {
  slug: 'cta',
  interfaceName: 'PageCTABlock',
  fields: [
    { name: 'eyebrow', type: 'text', localized: true },
    { name: 'heading', type: 'text', localized: true, required: true },
    { name: 'content', type: 'richText', localized: true },
    actionsField(),
  ],
}

const FeatureCardsBlock: Block = {
  slug: 'featureCards',
  interfaceName: 'PageFeatureCardsBlock',
  fields: [
    { name: 'eyebrow', type: 'text', localized: true },
    { name: 'heading', type: 'text', localized: true, required: true },
    { name: 'content', type: 'richText', localized: true },
    {
      name: 'cards',
      type: 'array',
      minRows: 1,
      maxRows: 6,
      required: true,
      fields: [
        { name: 'icon', type: 'select', options: ['heart', 'shield', 'delivery', 'vet', 'paw'], defaultValue: 'paw', required: true },
        { name: 'title', type: 'text', localized: true, required: true },
        { name: 'content', type: 'richText', localized: true },
        { name: 'href', type: 'text', validate: (value: string | null | undefined) => !value || validateCMSHref(value) },
      ],
    },
  ],
}

const ProductArchiveBlock: Block = {
  slug: 'productArchive',
  interfaceName: 'PageProductArchiveBlock',
  fields: [
    { name: 'eyebrow', type: 'text', localized: true },
    { name: 'heading', type: 'text', localized: true, required: true },
    { name: 'content', type: 'richText', localized: true },
    { name: 'source', type: 'select', options: ['featured', 'offers', 'latest', 'manual'], defaultValue: 'featured', required: true },
    { name: 'products', type: 'relationship', relationTo: 'products', hasMany: true, maxRows: 12, filterOptions: { status: { equals: 'active' } }, admin: { condition: (_, siblingData) => siblingData.source === 'manual' } },
    { name: 'limit', type: 'number', min: 1, max: 12, defaultValue: 4, required: true },
  ],
}

const PostArchiveBlock: Block = {
  slug: 'postArchive',
  interfaceName: 'PagePostArchiveBlock',
  fields: [
    { name: 'eyebrow', type: 'text', localized: true },
    { name: 'heading', type: 'text', localized: true, required: true },
    { name: 'content', type: 'richText', localized: true },
    { name: 'source', type: 'select', options: ['latest', 'manual'], defaultValue: 'latest', required: true },
    { name: 'posts', type: 'relationship', relationTo: 'posts', hasMany: true, maxRows: 12, filterOptions: { _status: { equals: 'published' } }, admin: { condition: (_, siblingData) => siblingData.source === 'manual' } },
    { name: 'limit', type: 'number', min: 1, max: 12, defaultValue: 3, required: true },
  ],
}

const NoticeBlock: Block = {
  slug: 'notice',
  interfaceName: 'PageNoticeBlock',
  fields: [
    { name: 'tone', type: 'select', options: ['information', 'care', 'warning'], defaultValue: 'information', required: true },
    { name: 'content', type: 'richText', localized: true, required: true },
  ],
}

const ApplicationSlotBlock: Block = {
  slug: 'applicationSlot',
  interfaceName: 'PageApplicationSlotBlock',
  fields: [{ name: 'slot', type: 'select', options: [...APPLICATION_SLOTS], required: true }],
}

export const PAGE_LAYOUT_BLOCKS = [
  RichTextBlock,
  MediaTextBlock,
  CTABlock,
  FeatureCardsBlock,
  ProductArchiveBlock,
  PostArchiveBlock,
  NoticeBlock,
  ApplicationSlotBlock,
]

export const pageHeroFields: Field[] = [
  { name: 'eyebrow', type: 'text', localized: true },
  { name: 'heading', type: 'text', localized: true },
  { name: 'lead', type: 'richText', localized: true },
  { name: 'media', type: 'relationship', relationTo: 'media' },
  { name: 'imagePosition', type: 'select', options: ['left', 'right'], defaultValue: 'right', required: true },
  actionsField(),
]
