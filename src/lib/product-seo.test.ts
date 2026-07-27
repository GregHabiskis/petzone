import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Product } from './commerce'
import { productMetaDescription, productMetaTitle, productPageMetadata } from './product-seo'

const product: Product = {
  id: 'royal-canin',
  slug: 'royal-canin-fit',
  name: 'Royal Canin Regular Fit 32',
  description: 'Complete and balanced dry food for adult cats.',
  shortDescription: 'Complete dry food for adult cats aged 1–7 years. Helps maintain ideal weight.',
  brand: 'Royal Canin',
  category: 'Cat',
  price: 2850,
  weightGrams: 2000,
  image: '/media/royal-canin-cat-food.jpg',
  inStock: true,
}

describe('productMetaTitle', () => {
  it('defaults to product title with Buy Online on Pet Zone', () => {
    expect(productMetaTitle(product)).toBe('Royal Canin Regular Fit 32 - Buy Online on Pet Zone')
  })

  it('prefers CMS seo.title override when set', () => {
    expect(
      productMetaTitle({
        ...product,
        seo: { title: 'Custom Meta Title' },
      }),
    ).toBe('Custom Meta Title')
  })

  it('ignores blank CMS seo.title and falls back to default', () => {
    expect(productMetaTitle({ ...product, seo: { title: '  ' } })).toBe(
      'Royal Canin Regular Fit 32 - Buy Online on Pet Zone',
    )
  })
})

describe('productMetaDescription', () => {
  it('defaults to short description plus Shop now!', () => {
    expect(productMetaDescription(product)).toBe(
      'Complete dry food for adult cats aged 1–7 years. Helps maintain ideal weight. Shop now!',
    )
  })

  it('prefers CMS seo.description override when set', () => {
    expect(
      productMetaDescription({
        ...product,
        seo: { description: 'Staff-written meta description.' },
      }),
    ).toBe('Staff-written meta description.')
  })

  it('falls back when shortDescription is missing', () => {
    const bare = { ...product, shortDescription: undefined }
    expect(productMetaDescription(bare)).toBe(
      'Shop authentic pet products at Pet Zone Bangladesh. Shop now!',
    )
  })
})

describe('productPageMetadata', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('returns absolute title so layout template does not double brand', () => {
    const meta = productPageMetadata(product)
    expect(meta.title).toEqual({ absolute: 'Royal Canin Regular Fit 32 - Buy Online on Pet Zone' })
    expect(meta.description).toBe('Complete dry food for adult cats aged 1–7 years. Helps maintain ideal weight. Shop now!')
    expect(meta.alternates).toEqual({ canonical: '/product/royal-canin-fit' })
  })

  it('uses CMS canonical when provided', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://petzone.com.bd')
    const meta = productPageMetadata({
      ...product,
      seo: { canonical: 'https://petzone.com.bd/product/royal-canin-fit' },
    })
    expect(meta.alternates).toEqual({
      canonical: 'https://petzone.com.bd/product/royal-canin-fit',
    })
  })
})
