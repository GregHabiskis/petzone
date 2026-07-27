// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  deriveWooPrice,
  groupWooProducts,
  inferWeightGrams,
  parseWooCommerceCSV,
  plainTextFromHTML,
  productImageURLToRelativePath,
  workbookFallbackPrice,
} from './woocommerce-import'

const headers = [
  'ID', 'Type', 'SKU', 'Name', 'Published', 'Visibility in catalog', 'Short description',
  'Description', 'Tax status', 'Sale price', 'Regular price', 'Images', 'Parent',
]

describe('WooCommerce source parsing', () => {
  it('recovers fragmented records and groups variations', () => {
    const row = (values: string[]) => [...values, ...Array(headers.length - values.length).fill('')].join(',')
    const csv = [
      headers.join(','),
      '10,variable,,Parent,1,visible,,First line',
      'continued, with comma,taxable,90,100,https://petzone.com.bd/wp-content/uploads/2025/01/a.png,',
      row(['11', 'variation', '', 'Small', '', '', '', '', 'taxable', '90', '100', '', 'id:10']),
    ].join('\n')

    const parsed = parseWooCommerceCSV(csv)
    expect(parsed).toMatchObject({ recoveredRecordCount: 1, ignoredFragmentCount: 1 })
    expect(parsed.records[0].fields.Description).toBe('First line\ncontinued, with comma')
    expect(groupWooProducts(parsed.records)[0]).toMatchObject({ effectiveType: 'variable', variants: [{ id: '11' }] })
  })
})

describe('WooCommerce value resolution', () => {
  it.each([
    ['Food 1.5kg', 1500],
    ['Treat 250 grams', 250],
    ['Creamy treat 15g*4', 60],
    ['Pouch combo 4×100g', 400],
    ['Creamy treat 25 sachets x 14g', 350],
    ['Bentonite clumping cat litter 10L', 7800],
    ['Tofu cat litter 6L', 2400],
    ['Cat shampoo 250ml', 250],
  ])('infers %s as %i grams', (name, expected) => {
    expect(inferWeightGrams(name)).toBe(expected)
  })

  it('uses WooCommerce prices before workbook E then D plus 50', () => {
    expect(deriveWooPrice('90', '100')).toEqual({ price: 90, compareAtPrice: 100 })
    expect(deriveWooPrice('', '100')).toEqual({ price: 100 })
    expect(workbookFallbackPrice(100, 120)).toBe(120)
    expect(workbookFallbackPrice(100, '')).toBe(150)
  })

  it('maps image URLs safely and converts HTML to readable text', () => {
    expect(productImageURLToRelativePath('https://petzone.com.bd/wp-content/uploads/2025/01/Food%20Bag.png')).toBe('2025/01/Food Bag.png')
    expect(() => productImageURLToRelativePath('https://petzone.com.bd/private/a.png')).toThrow('outside WordPress uploads')
    expect(plainTextFromHTML('<h2>Details</h2><ul><li>One</li><li>Two &amp; three</li></ul>')).toBe('Details\n- One\n- Two & three')
  })
})
