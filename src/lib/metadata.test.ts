import { describe, expect, it } from 'vitest'
import {
  contentMetadata,
  normalizeCanonical,
  siteSettingsMetadata,
  utilityMetadata,
} from './metadata'

const siteURL = 'https://petzone.com.bd'

describe('metadata helpers', () => {
  it('accepts root-relative and same-site HTTPS canonicals only', () => {
    expect(normalizeCanonical('/about', '/fallback', siteURL)).toBe('/about')
    expect(normalizeCanonical('https://petzone.com.bd/about', '/fallback', siteURL)).toBe('https://petzone.com.bd/about')
    expect(normalizeCanonical('http://petzone.com.bd/about', '/fallback', siteURL)).toBe('/fallback')
    expect(normalizeCanonical('https://example.com/about', '/fallback', siteURL)).toBe('/fallback')
    expect(normalizeCanonical('//example.com/about', '/fallback', siteURL)).toBe('/fallback')
  })

  it('maps Site Settings default SEO into root metadata', () => {
    expect(siteSettingsMetadata({
      defaultSeo: {
        title: 'Pet Zone Bangladesh',
        description: 'Trusted pet care.',
        image: { url: '/media/default.jpg' },
      },
    }, siteURL)).toMatchObject({
      title: { default: 'Pet Zone Bangladesh', template: '%s | Pet Zone' },
      description: 'Trusted pet care.',
      openGraph: { images: ['/media/default.jpg'] },
    })
  })

  it('keeps Bangla post metadata and applies safe canonical and image mapping', () => {
    const metadata = contentMetadata({
      title: 'বিড়ালের যত্ন',
      excerpt: 'সহজ যত্নের পরামর্শ',
      seo: { canonical: '/blog/cat-care', image: { url: '/media/cat.jpg' } },
    }, { canonical: '/blog/cat-care', type: 'article', siteURL })

    expect(metadata).toMatchObject({
      title: { absolute: 'বিড়ালের যত্ন' },
      description: 'সহজ যত্নের পরামর্শ',
      alternates: { canonical: '/blog/cat-care' },
      openGraph: { title: 'বিড়ালের যত্ন', type: 'article', images: ['/media/cat.jpg'] },
    })
  })

  it('forces utility routes to noindex and nofollow', () => {
    expect(utilityMetadata('Cart')).toMatchObject({ robots: { index: false, follow: false } })
  })
})
