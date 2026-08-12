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
import {
  hasLegacyNewlineText,
  isLexicalRichText,
  lexicalNodeTypes,
  lexicalTextContent,
  normalizeProductDescription,
  normalizeProductPlainText,
} from './product-description'
import { buildConfig } from 'payload'
import { editorConfigFactory, lexicalEditor } from '@payloadcms/richtext-lexical'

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

describe('product description normalization', () => {
  async function editorConfig() {
    const config = await buildConfig({ secret: 'test-secret', db: { defaultIDType: 'number' } as never, editor: lexicalEditor() })
    return editorConfigFactory.fromField({ field: { name: 'description', type: 'richText', editor: config.editor } })
  }

  it('converts escaped newlines into paragraphs without visible slash sequences', async () => {
    const state = normalizeProductDescription('Line one\\nLine two', { editorConfig: await editorConfig() })
    expect(isLexicalRichText(state)).toBe(true)
    expect(hasLegacyNewlineText(state?.root)).toBe(false)
    expect(lexicalTextContent(state)).not.toContain('\\n')
  })

  it('creates separate paragraphs for blank-line boundaries', async () => {
    const state = normalizeProductDescription('Paragraph one.\\n\\nParagraph two.', { editorConfig: await editorConfig() })
    expect(state?.root.children.filter((node) => node.type === 'paragraph')).toHaveLength(2)
  })

  it('creates conservative headings and unordered/ordered lists', async () => {
    const state = normalizeProductDescription('Benefits:\\n- One\\n- Two\\n\\nDirections:\\n1. First\\n2. Second', { editorConfig: await editorConfig() })
    expect(lexicalNodeTypes(state)).toEqual(expect.arrayContaining(['heading', 'list', 'listitem']))
    expect(state?.root.children.filter((node) => node.type === 'heading')).toHaveLength(2)
    expect(state?.root.children.filter((node) => node.type === 'list').map((node) => (node as { listType?: string }).listType)).toEqual(['bullet', 'number'])
  })

  it('preserves safe HTML structure and removes unsafe tags', async () => {
    const state = normalizeProductDescription('<h2>Details</h2><p><strong>Good</strong> <em>food</em></p><ul><li>One</li></ul><script>alert(1)</script><a href="javascript:alert(1)">bad</a><a href="https://petzone.com.bd">safe</a>', { editorConfig: await editorConfig() })
    expect(lexicalNodeTypes(state)).toEqual(expect.arrayContaining(['heading', 'paragraph', 'list', 'listitem']))
    expect(lexicalTextContent(state)).toContain('Good food')
    expect(JSON.stringify(state)).not.toContain('javascript:')
    expect(JSON.stringify(state)).not.toContain('alert')
  })

  it('leaves valid Lexical data untouched and is idempotent', async () => {
    const options = { editorConfig: await editorConfig() }
    const valid = normalizeProductDescription('<p>Manually edited <strong>description</strong>.</p>', options)
    expect(normalizeProductDescription(valid, options)).toEqual(valid)
    const first = normalizeProductDescription('Benefits:\\n- One\\n- Two', options)
    const second = normalizeProductDescription(first, options)
    expect(second).toEqual(first)
  })

  it('handles empty values, Bengali text, HTML entities, and short text', async () => {
    const options = { editorConfig: await editorConfig() }
    expect(normalizeProductDescription(null, options)).toBeNull()
    expect(normalizeProductDescription('   ', options)).toBeNull()
    expect(lexicalTextContent(normalizeProductDescription('উপকারিতা:\\n- সহজ যত্ন &amp; নিরাপদ', options))).toContain('উপকারিতা')
    expect(normalizeProductPlainText('<p>One &amp; two</p><br>Three')).toBe('One & two\nThree')
  })
})
