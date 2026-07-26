import { describe, expect, it } from 'vitest'
import type { Product as PayloadProduct } from '@/payload-types'
import { mapStorefrontProduct } from './storefront-products'

const englishProduct = {
  id: 42,
  name: 'Chicken Dinner',
  slug: 'chicken-dinner',
  description: {
    root: {
      type: 'root',
      children: [{ type: 'paragraph', version: 1, children: [{ type: 'text', version: 1, text: 'Balanced daily food.' }] }],
      direction: null,
      format: '',
      indent: 0,
      version: 1,
    },
  },
  shortDescription: 'Complete adult cat food.',
  brand: { id: 3, name: 'Pet Brand', slug: 'pet-brand', updatedAt: '', createdAt: '' },
  categories: [{ id: 5, name: 'Food', slug: 'food', updatedAt: '', createdAt: '' }],
  petTypes: ['Cat'],
  images: [{ id: 8, alt: 'Chicken Dinner bag', url: '/api/media/file/chicken.jpg', updatedAt: '', createdAt: '' }],
  price: 850,
  weightGrams: 1000,
  compareAtPrice: 950,
  sku: 'CAT-001',
  stock: 4,
  status: 'active',
  seo: { title: 'Chicken Dinner SEO', description: 'Shop Chicken Dinner.' },
  updatedAt: '',
  createdAt: '',
} satisfies PayloadProduct

const bengaliProduct = {
  ...englishProduct,
  name: 'চিকেন ডিনার',
  shortDescription: 'প্রাপ্তবয়স্ক বিড়ালের সম্পূর্ণ খাবার।',
  description: {
    root: {
      ...englishProduct.description.root,
      children: [{ type: 'paragraph', version: 1, children: [{ type: 'text', version: 1, text: 'সুষম দৈনিক খাবার।' }] }],
    },
  },
  seo: { title: 'চিকেন ডিনার এসইও', description: 'চিকেন ডিনার কিনুন।' },
} satisfies PayloadProduct

describe('mapStorefrontProduct', () => {
  it('maps localized Payload data and populated relationships to the storefront shape', () => {
    expect(mapStorefrontProduct(englishProduct, bengaliProduct)).toEqual({
      id: '42',
      slug: 'chicken-dinner',
      name: { en: 'Chicken Dinner', bn: 'চিকেন ডিনার' },
      description: { en: 'Balanced daily food.', bn: 'সুষম দৈনিক খাবার।' },
      shortDescription: { en: 'Complete adult cat food.', bn: 'প্রাপ্তবয়স্ক বিড়ালের সম্পূর্ণ খাবার।' },
      brand: 'Pet Brand',
      category: 'Cat',
      price: 850,
      weightGrams: 1000,
      compareAtPrice: 950,
      image: '/api/media/file/chicken.jpg',
      inStock: true,
      badge: 'Sale',
      seo: {
        title: { en: 'Chicken Dinner SEO', bn: 'চিকেন ডিনার এসইও' },
        description: { en: 'Shop Chicken Dinner.', bn: 'চিকেন ডিনার কিনুন।' },
      },
    })
  })

  it('falls back safely when optional localized values and populated media are missing', () => {
    const product = mapStorefrontProduct({
      ...englishProduct,
      brand: 3,
      categories: [5],
      petTypes: null,
      images: [8],
      compareAtPrice: null,
      stock: 0,
      description: null,
      shortDescription: null,
      seo: undefined,
    })

    expect(product).toMatchObject({
      brand: 'Unknown brand',
      category: 'Other',
      image: '/media/petzone-logo.png',
      inStock: false,
      name: { en: 'Chicken Dinner', bn: 'Chicken Dinner' },
    })
    expect(product).not.toHaveProperty('compareAtPrice')
    expect(product).not.toHaveProperty('description')
    expect(product).not.toHaveProperty('shortDescription')
  })
})
