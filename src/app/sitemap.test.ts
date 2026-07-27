import { describe, expect, it } from 'vitest'
import { buildSitemap } from './sitemap'

describe('buildSitemap', () => {
  it('uses CMS documents and their real timestamps without utility routes', () => {
    const entries = buildSitemap('https://petzone.com.bd', {
      pages: [{ slug: 'home', updatedAt: '2026-07-01T00:00:00.000Z' }, { slug: 'about', updatedAt: '2026-07-02T00:00:00.000Z' }, { slug: 'cart', updatedAt: '2026-07-02T00:00:00.000Z' }, { slug: 'unknown', updatedAt: '2026-07-02T00:00:00.000Z' }],
      posts: [{ slug: 'bangla-care', updatedAt: '2026-07-03T00:00:00.000Z' }],
      products: [{ slug: 'cat-food', updatedAt: '2026-07-04T00:00:00.000Z' }],
    })

    expect(entries).toContainEqual(expect.objectContaining({ url: 'https://petzone.com.bd/', lastModified: new Date('2026-07-01T00:00:00.000Z') }))
    expect(entries).toContainEqual(expect.objectContaining({ url: 'https://petzone.com.bd/about', lastModified: new Date('2026-07-02T00:00:00.000Z') }))
    expect(entries).toContainEqual(expect.objectContaining({ url: 'https://petzone.com.bd/blog/bangla-care', lastModified: new Date('2026-07-03T00:00:00.000Z') }))
    expect(entries).toContainEqual(expect.objectContaining({ url: 'https://petzone.com.bd/product/cat-food', lastModified: new Date('2026-07-04T00:00:00.000Z') }))
    expect(entries.some(({ url }) => /cart|checkout|account|orders|track-order|register/.test(url))).toBe(false)
  })
})
