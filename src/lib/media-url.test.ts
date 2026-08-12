import { describe, expect, it } from 'vitest'
import { FALLBACK_PRODUCT_IMAGE, normalizeMediaURL, storefrontImageSrc } from './media-url'

describe('normalizeMediaURL', () => {
  it('keeps root-relative media paths', () => {
    expect(normalizeMediaURL('/api/media/file/cat.jpg')).toBe('/api/media/file/cat.jpg')
    expect(normalizeMediaURL('/api/media/file/cat.jpg?prefix=media')).toBe('/api/media/file/cat.jpg?prefix=media')
    expect(normalizeMediaURL('/api/popup-media/file/offer.webp?prefix=popup-media')).toBe('/api/popup-media/file/offer.webp?prefix=popup-media')
    expect(normalizeMediaURL('/media/petzone-logo.png')).toBe('/media/petzone-logo.png')
  })

  it('strips absolute app hosts down to pathname + search for Payload media', () => {
    expect(
      normalizeMediaURL('https://petzone.com.bd/api/media/file/cat.jpg?prefix=media'),
    ).toBe('/api/media/file/cat.jpg?prefix=media')
    expect(
      normalizeMediaURL('http://localhost:3000/api/media/file/cat.jpg?prefix=media'),
    ).toBe('/api/media/file/cat.jpg?prefix=media')
    expect(
      normalizeMediaURL('https://petzone.com.bd/media/petzone-logo.png'),
    ).toBe('/media/petzone-logo.png')
    expect(
      normalizeMediaURL('https://petzone.com.bd/api/popup-media/file/offer.webp?prefix=popup-media'),
    ).toBe('/api/popup-media/file/offer.webp?prefix=popup-media')
  })

  it('encodes media filename segments safely for next/image', () => {
    expect(normalizeMediaURL('/api/media/file/Cat Food.jpg?prefix=media')).toBe(
      '/api/media/file/Cat%20Food.jpg?prefix=media',
    )
  })

  it('returns undefined for empty values and keeps non-media absolute URLs', () => {
    expect(normalizeMediaURL(undefined)).toBeUndefined()
    expect(normalizeMediaURL('')).toBeUndefined()
    expect(normalizeMediaURL('   ')).toBeUndefined()
    expect(normalizeMediaURL('https://cdn.example.com/x.jpg')).toBe('https://cdn.example.com/x.jpg')
    expect(normalizeMediaURL('not a url')).toBeUndefined()
    expect(normalizeMediaURL(42 as unknown as string)).toBeUndefined()
  })

  it('falls back for missing product images', () => {
    expect(storefrontImageSrc(undefined)).toBe(FALLBACK_PRODUCT_IMAGE)
    expect(storefrontImageSrc('/api/media/file/cat.jpg')).toBe('/api/media/file/cat.jpg')
  })
})
