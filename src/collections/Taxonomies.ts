import type { CollectionConfig } from 'payload'
import {
  invalidateBrandPublicCache,
  invalidateBrandPublicCacheAfterDelete,
  invalidateCategoryPublicCache,
  invalidateCategoryPublicCacheAfterDelete,
} from '@/lib/public-cache-hooks'
import { isStaff } from './Users'

// Public read (storefront taxonomy), staff-only writes. Never rely on Payload's
// default access: it allows any authenticated user, including customers.
const shared = (slug: string): CollectionConfig => ({
  slug,
  access: { create: isStaff, read: () => true, update: isStaff, delete: isStaff },
  hooks: slug === 'brands'
    ? { afterChange: [invalidateBrandPublicCache], afterDelete: [invalidateBrandPublicCacheAfterDelete] }
    : { afterChange: [invalidateCategoryPublicCache], afterDelete: [invalidateCategoryPublicCacheAfterDelete] },
  admin: { useAsTitle: 'name' },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'slug', type: 'text', unique: true, index: true, required: true },
    { name: 'description', type: 'textarea' },
    { name: 'image', type: 'relationship', relationTo: 'media' },
    {
      name: 'seo',
      type: 'group',
      fields: [
        { name: 'title', type: 'text' },
        { name: 'description', type: 'textarea' },
      ],
    },
  ],
})

export const Brands = shared('brands')
export const Categories = shared('categories')
