import { describe, expect, it } from 'vitest'
import { normalizeMediaURL } from './media-url'

describe('normalizeMediaURL', () => {
  it('keeps root-relative media paths', () => {
    expect(normalizeMediaURL('/api/media/file/cat.jpg')).toBe('/api/media/file/cat.jpg')
    expect(normalizeMediaURL('/api/media/file/cat.jpg?prefix=media')).toBe('/api/media/file/cat.jpg?prefix=media')
    expect(normalizeMediaURL('/media/petzone-logo.png')).toBe('/media/petzone-logo.png')
  })

  it('strips absolute app hosts down to pathname + search for Payload media', () => {
    expect(
      normalizeMediaURL('https://petzonekhulna.netlify.app/api/media/file/cat.jpg?prefix=media'),
    ).toBe('/api/media/file/cat.jpg?prefix=media')
    expect(
      normalizeMediaURL('http://localhost:3000/api/media/file/cat.jpg?prefix=media'),
    ).toBe('/api/media/file/cat.jpg?prefix=media')
    expect(
      normalizeMediaURL('https://petzone.com.bd/media/petzone-logo.png'),
    ).toBe('/media/petzone-logo.png')
  })

  it('returns undefined for empty values and keeps non-media absolute URLs', () => {
    expect(normalizeMediaURL(undefined)).toBeUndefined()
    expect(normalizeMediaURL('')).toBeUndefined()
    expect(normalizeMediaURL('   ')).toBeUndefined()
    expect(normalizeMediaURL('https://cdn.example.com/x.jpg')).toBe('https://cdn.example.com/x.jpg')
  })
})
