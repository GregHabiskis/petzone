import type { CollectionConfig } from 'payload'
import { validateCanonical } from '@/lib/metadata'
import { invalidateProductPublicCache, invalidateProductPublicCacheAfterDelete } from '@/lib/public-cache-hooks'
import { isStaff } from './Users'

export const Products: CollectionConfig = {
  slug: 'products',
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'sku', 'brand', 'price', 'stock', 'status'],
    components: {
      beforeList: ['/components/admin/product-csv-manager#ProductCSVManager'],
    },
  },
  access: {
    create: isStaff,
    // Public readers see active products only — drafts/archived (and their
    // stock levels) are internal. Local-API callers use overrideAccess.
    read: ({ req: { user } }) => {
      if (user?.collection === 'users') return true
      return { status: { equals: 'active' } }
    },
    update: isStaff,
    delete: isStaff,
  },
  hooks: {
    afterChange: [invalidateProductPublicCache],
    afterDelete: [invalidateProductPublicCacheAfterDelete],
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'slug', type: 'text', unique: true, index: true, required: true },
    { name: 'productType', type: 'select', options: ['simple', 'variable'], defaultValue: 'simple', required: true },
    { name: 'attributes', type: 'json', admin: { description: 'Variable-product option groups, for example Color and Size with their allowed values.' } },
    { name: 'featured', type: 'checkbox', defaultValue: false },
    { name: 'featuredOrder', type: 'number', min: 0, admin: { condition: (_, siblingData) => Boolean(siblingData.featured) } },
    { name: 'description', type: 'richText' },
    { name: 'shortDescription', type: 'textarea' },
    { name: 'brand', type: 'relationship', relationTo: 'brands', required: true },
    { name: 'categories', type: 'relationship', relationTo: 'categories', hasMany: true },
    { name: 'petTypes', type: 'select', hasMany: true, options: ['Cat', 'Dog', 'Bird', 'Rabbit', 'Fish'] },
    { name: 'images', type: 'relationship', relationTo: 'media', hasMany: true, required: true },
    { name: 'price', type: 'number', min: 0, required: true },
    {
      name: 'weightGrams',
      type: 'number',
      min: 1,
      required: true,
      admin: { description: 'Shipping weight for one unit, in grams' },
    },
    { name: 'compareAtPrice', type: 'number', min: 0 },
    { name: 'sku', type: 'text', unique: true, index: true, required: true },
    { name: 'stock', type: 'number', min: 0, defaultValue: 0, required: true },
    { name: 'status', type: 'select', defaultValue: 'draft', options: ['draft', 'active', 'archived'] },
    {
      name: 'variants',
      type: 'array',
      maxRows: 100,
      fields: [
        { name: 'name', type: 'text', required: true },
        { name: 'options', type: 'json', required: true, admin: { description: 'Selected attribute values for this variant, for example {"Color":"Black","Size":"Large"}.' } },
        { name: 'sku', type: 'text', required: true },
        { name: 'price', type: 'number', min: 0, required: true },
        { name: 'compareAtPrice', type: 'number', min: 0 },
        { name: 'weightGrams', type: 'number', min: 1, required: true },
        { name: 'stock', type: 'number', min: 0, defaultValue: 0, required: true },
        { name: 'image', type: 'relationship', relationTo: 'media' },
      ],
    },
    {
      name: 'details',
      type: 'group',
      fields: [
        { name: 'ingredients', type: 'richText' },
        { name: 'usage', type: 'richText' },
        { name: 'storage', type: 'richText' },
        { name: 'origin', type: 'text' },
        { name: 'prescriptionRequired', type: 'checkbox', defaultValue: false },
        { name: 'safetyNote', type: 'textarea' },
      ],
    },
    {
      name: 'seo',
      type: 'group',
      admin: {
        description:
          'Optional overrides. Leave blank to use defaults from the product name, short description, and first image.',
      },
      fields: [
        {
          name: 'title',
          type: 'text',
          admin: {
            description: 'Default when empty: [Product name] - Buy Online on Pet Zone',
          },
        },
        {
          name: 'description',
          type: 'textarea',
          admin: {
            description: 'Default when empty: [Short description] Shop now!',
          },
        },
        {
          name: 'image',
          type: 'relationship',
          relationTo: 'media',
          admin: { description: 'Default when empty: first product image from the Images field.' },
        },
        { name: 'canonical', type: 'text', validate: validateCanonical },
      ],
    },
  ],
}
