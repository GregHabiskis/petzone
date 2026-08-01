import type { Access, CollectionConfig } from 'payload'
import { validateCanonical } from '@/lib/metadata'
import {
  invalidatePagePublicCache,
  invalidatePagePublicCacheAfterDelete,
  invalidatePostPublicCache,
  invalidatePostPublicCacheAfterDelete,
} from '@/lib/public-cache-hooks'
import { isStaff } from './Users'
import { PAGE_LAYOUT_BLOCKS, pageHeroFields, validatePageLayout, type LayoutValue } from '../blocks/page-blocks'

// Public readers only ever see published documents; staff see drafts too.
// Without this, Payload's default access would let any authenticated user
// (including storefront customers) rewrite or delete site content.
const publishedRead: Access = ({ req: { user } }) => {
  if (user?.collection === 'users') return true
  return { _status: { equals: 'published' } }
}

const contentAccess = {
  create: isStaff,
  read: publishedRead,
  readVersions: isStaff,
  update: isStaff,
  delete: isStaff,
}

const seo = {
  name: 'seo',
  type: 'group' as const,
  fields: [
    { name: 'title', type: 'text' as const },
    { name: 'description', type: 'textarea' as const },
    { name: 'image', type: 'relationship' as const, relationTo: 'media' as const },
    { name: 'canonical', type: 'text' as const, validate: validateCanonical },
    { name: 'noIndex', type: 'checkbox' as const },
  ],
}

export const Pages: CollectionConfig = {
  slug: 'pages',
  access: contentAccess,
  hooks: { afterChange: [invalidatePagePublicCache], afterDelete: [invalidatePagePublicCacheAfterDelete] },
  versions: { drafts: true },
  admin: { useAsTitle: 'title' },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'slug', type: 'text', unique: true, index: true, required: true },
    { name: 'heroImage', type: 'relationship', relationTo: 'media' },
    { name: 'hero', type: 'group', fields: pageHeroFields },
    { name: 'content', type: 'richText', admin: { style: { minHeight: '500px' } } },
    {
      name: 'layout',
      type: 'blocks',
      blocks: PAGE_LAYOUT_BLOCKS,
      maxRows: 30,
      admin: { initCollapsed: true },
      validate: (value, { data }) => {
        const page = data as { slug?: unknown } | undefined
        return validatePageLayout(value as LayoutValue, typeof page?.slug === 'string' ? page.slug : undefined)
      },
    },
    seo,
  ],
}

export const Posts: CollectionConfig = {
  slug: 'posts',
  access: contentAccess,
  hooks: { afterChange: [invalidatePostPublicCache], afterDelete: [invalidatePostPublicCacheAfterDelete] },
  versions: { drafts: true },
  admin: { useAsTitle: 'title', defaultColumns: ['title', 'publishedAt', '_status'] },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'slug', type: 'text', unique: true, index: true, required: true },
    { name: 'category', type: 'text', required: true },
    { name: 'excerpt', type: 'textarea' },
    { name: 'content', type: 'richText', admin: { style: { minHeight: '500px' } } },
    { name: 'featuredImage', type: 'relationship', relationTo: 'media' },
    { name: 'publishedAt', type: 'date' },
    seo,
  ],
}
