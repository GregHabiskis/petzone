import { describe, expect, it } from 'vitest'
import { PAGE_LAYOUT_BLOCKS, validateCMSHref, validatePageLayout } from './page-blocks'

describe('Page layout blocks', () => {
  it('exposes only the constrained block set', () => {
    expect(PAGE_LAYOUT_BLOCKS.map((block) => block.slug)).toEqual([
      'richText',
      'mediaText',
      'cta',
      'featureCards',
      'productArchive',
      'postArchive',
      'notice',
      'applicationSlot',
    ])
  })

  it('accepts internal, anchor, and HTTPS links but rejects unsafe protocols', () => {
    expect(validateCMSHref('/shop?pet=Cat')).toBe(true)
    expect(validateCMSHref('#appointment')).toBe(true)
    expect(validateCMSHref('https://wa.me/8801787101001')).toBe(true)
    expect(validateCMSHref('//evil.example')).toContain('internal path')
    expect(validateCMSHref('javascript:alert(1)')).toContain('HTTPS')
  })

  it('rejects duplicate and page-inappropriate application slots', () => {
    expect(validatePageLayout([
      { blockType: 'applicationSlot', slot: 'shopCatalog' },
      { blockType: 'applicationSlot', slot: 'shopCatalog' },
    ], 'shop')).toContain('only appear once')
    expect(validatePageLayout([{ blockType: 'applicationSlot', slot: 'checkout' }], 'shop')).toContain('not allowed')
    expect(validatePageLayout([{ blockType: 'applicationSlot', slot: 'shopCatalog' }], 'shop')).toBe(true)
  })
})
