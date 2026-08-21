import type { GlobalConfig } from 'payload'
import { isStaff } from '@/collections/Users'
import { invalidateShippingPublicCache } from '@/lib/public-cache-hooks'

function normalizeAreaInput(value: string): string {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ')
}

function isBlank(value: unknown): boolean {
  return typeof value !== 'string' || normalizeAreaInput(value).length === 0
}

export const Shipping: GlobalConfig = {
  slug: 'shipping',
  label: 'Shipping',
  access: {
    read: isStaff,
    update: isStaff,
  },
  hooks: {
    afterChange: [invalidateShippingPublicCache],
  },
  fields: [
    {
      name: 'deliveryUnavailableAreas',
      type: 'array',
      label: 'Delivery Unavailable Areas',
      admin: {
        description: 'Customers whose checkout address matches one of these areas will not be able to place a home-delivery order.',
      },
      fields: [
        {
          name: 'area',
          type: 'text',
          required: true,
          maxLength: 100,
          admin: {
            placeholder: 'e.g. Khulna, Sonadanga, Dhaka Division',
          },
        },
      ],
      validate: (value: unknown) => {
        if (value == null) return true
        if (!Array.isArray(value)) return 'Delivery Unavailable Areas must be a list.'
        const seen = new Map<string, number>()
        for (let index = 0; index < value.length; index += 1) {
          const row = value[index] as unknown
          const raw = row && typeof row === 'object' && 'area' in (row as Record<string, unknown>)
            ? (row as Record<string, unknown>).area
            : undefined
          if (isBlank(raw)) {
            return `Area ${index + 1}: enter a location name.`
          }
          const normalized = normalizeAreaInput(String(raw))
          if (normalized.length > 100) return `Area ${index + 1}: must be at most 100 characters.`
          const key = normalized.toLocaleLowerCase()
          const firstIndex = seen.get(key)
          if (firstIndex !== undefined) {
            return `Area ${index + 1} duplicates area ${firstIndex + 1}: “${normalized}”.`
          }
          seen.set(key, index)
        }
        return true
      },
    },
  ],
}
