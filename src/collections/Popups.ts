import type { CollectionConfig, NumberFieldValidation } from 'payload'
import { ValidationError } from 'payload'
import { invalidatePopupPublicCache, invalidatePopupPublicCacheAfterDelete } from '@/lib/public-cache-hooks'
import {
  calculatePopupExpiresAt,
  isPopupDisplayLocation,
  isPopupDuration,
  POPUP_DISPLAY_LOCATIONS,
  POPUP_DURATION_TYPES,
  validatePopupDestination,
  type PopupDurationType,
} from '@/lib/popup'
import { isStaff } from './Users'

const validateDuration: NumberFieldValidation = (value, { siblingData }) => {
  const durationType = (siblingData as { durationType?: unknown }).durationType
  if (durationType === 'permanent') return true
  if (!Number.isInteger(value) || Number(value) <= 0) return 'Enter a positive whole number for the popup duration.'
  return true
}

const validatePriority: NumberFieldValidation = (value) =>
  Number.isInteger(value) && Number(value) >= 0 ? true : 'Priority must be a whole number of 0 or higher.'

function relationProvided(value: unknown): boolean {
  if (typeof value === 'number' || typeof value === 'string') return Boolean(value)
  return Boolean(value && typeof value === 'object' && 'id' in value && (value as { id?: unknown }).id)
}

function popupValidationError(path: string, message: string): never {
  throw new ValidationError({ collection: 'popups', errors: [{ path, message }] })
}

export async function normalizePopupBeforeValidate({ data, originalDoc }: { data: Record<string, unknown>; originalDoc?: Record<string, unknown> }) {
  const merged = { ...(originalDoc || {}), ...data }
  const displayLocation = merged.displayLocation
  const durationType = merged.durationType

  if (!isPopupDisplayLocation(displayLocation)) popupValidationError('displayLocation', 'Choose where this popup should appear.')
  if (!isPopupDuration(durationType)) popupValidationError('durationType', 'Choose how long this popup should remain active.')
  if (!relationProvided(merged.image)) popupValidationError('image', 'Select a popup image.')
  if (displayLocation === 'product' && !relationProvided(merged.product)) popupValidationError('product', 'Select a product for a specific product popup.')

  const startAt = merged.startAt || new Date().toISOString()
  const startDate = new Date(String(startAt))
  if (Number.isNaN(startDate.getTime())) popupValidationError('startAt', 'Enter a valid popup start date.')
  data.startAt = startDate.toISOString()

  if (displayLocation !== 'product') data.product = null
  if (durationType === 'permanent') {
    data.duration = null
    data.expiresAt = null
  } else {
    const duration = typeof merged.duration === 'number' ? merged.duration : Number(merged.duration)
    const expiresAt = calculatePopupExpiresAt(data.startAt as string, durationType as PopupDurationType, duration)
    if (!expiresAt) popupValidationError('duration', 'Enter a positive whole number for the popup duration.')
    data.duration = duration
    data.expiresAt = expiresAt
  }

  if (typeof data.destinationURL === 'string') data.destinationURL = data.destinationURL.trim() || null
  return data
}

export const Popups: CollectionConfig = {
  slug: 'popups',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'active', 'displayLocation', 'startAt', 'expiresAt', 'updatedAt'],
  },
  access: {
    create: isStaff,
    read: isStaff,
    update: isStaff,
    delete: isStaff,
  },
  hooks: {
    beforeValidate: [async ({ data, originalDoc }) => normalizePopupBeforeValidate({ data: data as Record<string, unknown>, originalDoc: originalDoc as Record<string, unknown> | undefined })],
    afterChange: [invalidatePopupPublicCache],
    afterDelete: [invalidatePopupPublicCacheAfterDelete],
  },
  fields: [
    { name: 'title', type: 'text', required: true, admin: { description: 'Internal name used to identify this promotion in Payload Admin.' } },
    { name: 'active', type: 'checkbox', defaultValue: false, required: true, admin: { description: 'Inactive popups never appear, even when their dates are valid.' } },
    {
      name: 'image',
      type: 'relationship',
      relationTo: 'popup-media',
      required: true,
      admin: { description: 'Recommended: 1080 × 1350 px (4:5). Maximum original file size: 300 KB.' },
    },
    {
      name: 'displayLocation',
      type: 'select',
      required: true,
      options: POPUP_DISPLAY_LOCATIONS.map((value) => ({ value, label: {
        homepage: 'Homepage only',
        product: 'Specific Product Page',
        shop: 'Shop page only',
        blog: 'Blog page only',
        'vet-care': 'Vet Care page only',
        'offer-zone': 'Offer Zone page only',
        global: 'Entire public website',
      }[value] })),
      admin: { description: 'Global popups are limited to public frontend pages. Checkout, cart, account, orders, registration, and tracking are excluded.' },
    },
    {
      name: 'product',
      type: 'relationship',
      relationTo: 'products',
      admin: {
        condition: (_, siblingData) => siblingData?.displayLocation === 'product',
        description: 'Required for Specific Product Page. The popup matches the selected Payload product ID.',
      },
      filterOptions: { status: { equals: 'active' } },
      validate: (value: unknown, { siblingData }: { siblingData?: { displayLocation?: unknown } }) => siblingData?.displayLocation === 'product' && !relationProvided(value)
        ? 'Select the product where this popup should appear.'
        : true,
    },
    {
      name: 'startAt',
      type: 'date',
      admin: { description: 'When omitted, the popup starts when it is created.' },
    },
    {
      name: 'durationType',
      type: 'select',
      options: POPUP_DURATION_TYPES.map((value) => ({ value, label: value === 'permanent' ? 'Permanent' : value[0].toUpperCase() + value.slice(1) })),
      defaultValue: 'permanent',
      required: true,
    },
    {
      name: 'duration',
      type: 'number',
      min: 1,
      max: 3650,
      validate: validateDuration,
      admin: {
        condition: (_, siblingData) => siblingData?.durationType !== 'permanent',
        description: 'Positive whole number. Days, weeks, and months use calendar-aware scheduling.',
      },
    },
    {
      name: 'expiresAt',
      type: 'date',
      admin: { readOnly: true, description: 'Calculated automatically from Start At, Duration Type, and Duration.' },
    },
    {
      name: 'priority',
      type: 'number',
      min: 0,
      defaultValue: 0,
      required: true,
      validate: validatePriority,
      admin: { description: 'Higher priority wins when multiple active popups match the current page. Ties use newest creation time.' },
    },
    {
      name: 'destinationURL',
      type: 'text',
      validate: (value: string | null | undefined) => validatePopupDestination(value),
      admin: { description: 'Optional internal path or HTTPS URL. Leave blank for an informational popup.' },
    },
    {
      name: 'openLinkIn',
      type: 'select',
      options: [
        { value: 'same_tab', label: 'Same tab' },
        { value: 'new_tab', label: 'New tab' },
      ],
      defaultValue: 'same_tab',
      required: true,
      admin: { condition: (_, siblingData) => Boolean(siblingData?.destinationURL) },
    },
  ],
}
