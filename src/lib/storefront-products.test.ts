import { describe, expect, it } from 'vitest'
import type { Product as PayloadProduct } from '@/payload-types'
import { mapStorefrontProduct } from './storefront-products'

const document = {
  id: 42,
  productType: 'simple',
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

describe('mapStorefrontProduct', () => {
  it('maps one nonlocalized Payload document and populated relationships', () => {
    expect(mapStorefrontProduct(document)).toEqual({
      id: '42',
      slug: 'chicken-dinner',
      sku: 'CAT-001',
      name: 'Chicken Dinner',
      shortDescription: 'Complete adult cat food.',
      brand: 'Pet Brand',
      category: 'Cat',
      petTypes: ['Cat'],
      price: 850,
      weightGrams: 1000,
      compareAtPrice: 950,
      image: '/api/media/file/chicken.jpg',
      inStock: true,
      badge: 'Sale',
      seo: { title: 'Chicken Dinner SEO', description: 'Shop Chicken Dinner.' },
    })
  })

  it('keeps every pet type for multi-pet catalog filtering', () => {
    const product = mapStorefrontProduct({
      ...document,
      petTypes: ['Dog', 'Rabbit', 'Cat'],
    })
    expect(product.category).toBe('Dog')
    expect(product.petTypes).toEqual(['Dog', 'Rabbit', 'Cat'])
  })

  it('prefers card-sized media URLs when present', () => {
    const product = mapStorefrontProduct({
      ...document,
      images: [{
        id: 8,
        alt: 'Chicken Dinner bag',
        url: '/api/media/file/chicken.jpg',
        thumbnailURL: '/api/media/file/chicken-thumb.jpg',
        sizes: {
          card: { url: '/api/media/file/chicken-card.jpg' },
        },
        updatedAt: '',
        createdAt: '',
      }],
    })
    expect(product.image).toBe('/api/media/file/chicken-card.jpg')
  })

  it('normalizes absolute Payload media URLs for next/image', () => {
    const product = mapStorefrontProduct({
      ...document,
      images: [{
        id: 8,
        alt: 'Chicken Dinner bag',
        url: 'https://petzone.com.bd/api/media/file/chicken.jpg?prefix=media',
        updatedAt: '',
        createdAt: '',
      }],
      seo: {
        title: 'Chicken Dinner SEO',
        description: 'Shop Chicken Dinner.',
        image: {
          id: 9,
          alt: 'SEO',
          url: 'https://petzone.com.bd/api/media/file/seo.jpg?prefix=media',
          updatedAt: '',
          createdAt: '',
        },
      },
    })

    expect(product.image).toBe('/api/media/file/chicken.jpg?prefix=media')
    expect(product.seo?.image).toBe('/api/media/file/seo.jpg?prefix=media')
  })

  it('falls back safely when optional values and populated media are missing', () => {
    const product = mapStorefrontProduct({
      ...document,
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
      name: 'Chicken Dinner',
    })
    expect(product).not.toHaveProperty('petTypes')
    expect(product).not.toHaveProperty('compareAtPrice')
    expect(product).not.toHaveProperty('description')
    expect(product).not.toHaveProperty('shortDescription')
  })

  it('falls back safely when relationship and variant arrays are malformed', () => {
    const product = mapStorefrontProduct({
      ...document,
      categories: {} as never,
      petTypes: null,
      variants: {} as never,
    })

    expect(product.category).toBe('Other')
    expect(product).not.toHaveProperty('variants')
  })

  it('maps structured variant options and normalized variant media', () => {
    const product = mapStorefrontProduct({
      ...document,
      productType: 'variable',
      attributes: { Color: ['Black', 'White'], Size: ['Small', 'Large'] },
      variants: [{
        id: 'variant-black-small',
        name: 'Black / Small',
        options: { Color: 'Black', Size: 'Small' },
        sku: 'CAT-001-BS',
        price: 900,
        weightGrams: 1100,
        stock: 3,
        image: {
          id: 10,
          alt: 'Black bag',
          url: 'https://petzone.com.bd/api/media/file/black.jpg?prefix=media',
          thumbnailURL: 'https://petzone.com.bd/api/media/file/black-thumb.jpg?prefix=media',
          updatedAt: '',
          createdAt: '',
        },
      }],
    })

    expect(product.attributes).toEqual({ Color: ['Black', 'White'], Size: ['Small', 'Large'] })
    expect(product.variants?.[0]).toMatchObject({
      options: { Color: 'Black', Size: 'Small' },
      image: {
        url: '/api/media/file/black.jpg?prefix=media',
        thumbnailURL: '/api/media/file/black-thumb.jpg?prefix=media',
      },
    })
  })
})
