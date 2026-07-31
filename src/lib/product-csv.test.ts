import { parse } from 'csv-parse/sync'
import { describe, expect, it } from 'vitest'
import { PRODUCT_CSV_HEADERS, parseProductCSV, serializeProductCSVErrors, serializeProductsToCSV } from './product-csv'

const relations = {
  brands: [{ id: 'brand-id', names: ['Acme'] }],
  categories: [{ id: 'category-id', names: ['Food'] }],
  media: [{ id: 'media-id', names: ['food.jpg'] }, { id: 'media-variant', names: ['small.jpg'] }],
}

const product = {
  sku: 'SKU-1',
  slug: 'food',
  status: 'active',
  name: 'Food',
  description: 'English description',
  shortDescription: 'Short description',
  price: 125.5,
  compareAtPrice: 150,
  stock: 4,
  weightGrams: 500,
  brand: 'brand-id',
  categories: ['category-id'],
  petTypes: ['Cat'],
  images: ['media-id'],
  variants: [{ name: 'Small', sku: 'SKU-1-S', price: 125.5, stock: 4, options: { Size: 'Small' }, image: 'media-variant' }],
  details: { ingredients: 'Fish', usage: 'Daily', storage: 'Dry', safetyNote: 'Safe', origin: 'BD', prescriptionRequired: true },
  seo: { title: 'SEO', description: 'Description', canonical: '/food' },
}

describe('product CSV export', () => {
  it('keeps the stable schema and emits blank legacy Bangla columns', () => {
    const csv = serializeProductsToCSV([
      { ...product, sku: 'SKU-B', slug: 'second', name: 'Second' },
      { ...product, sku: 'SKU-A', slug: 'first', name: 'Food, "Best"', description: 'Line one\nLine two' },
    ])
    const records = parse(csv, { columns: true }) as Record<string, string>[]

    expect(csv.split('\r\n')[0]).toBe(PRODUCT_CSV_HEADERS.join(','))
    expect(records.map((record) => record.sku)).toEqual(['SKU-A', 'SKU-B'])
    expect(records[0].name_en).toBe('Food, "Best"')
    expect(records[0].description_en).toBe('Line one\nLine two')
    for (const [field, value] of Object.entries(records[0])) {
      if (field.endsWith('_bn')) expect(value).toBe('')
    }
    expect(JSON.parse(records[0].variants_json)[0]).toMatchObject({ name_en: 'Small', name_bn: '', options: { Size: 'Small' }, image_id: 'media-variant' })
    expect(csv.endsWith('\r\n')).toBe(true)
  })
})

describe('product CSV import', () => {
  it('uses *_en as authoritative plain product data and ignores *_bn', () => {
    const exported = serializeProductsToCSV([product])
    const csv = exported
      .replace(',Food,,English description,,Short description,', ',Food,বাংলা নাম,English description,বাংলা বিবরণ,Short description,')
      .replace('"name_bn":""', '"name_bn":"ছোট"')
    const result = parseProductCSV(csv, relations)

    expect(result.errors).toEqual([])
    expect(result.rows[0]).toMatchObject({
      row: 2,
      sku: 'SKU-1',
      data: {
        name: 'Food',
        shortDescription: 'Short description',
        price: 125.5,
        brand: 'brand-id',
        details: { origin: 'BD', prescriptionRequired: true, safetyNote: 'Safe' },
        seo: { title: 'SEO', description: 'Description', canonical: '/food' },
      },
    })
    expect(result.rows[0].data.variants[0]).toMatchObject({ name: 'Small', sku: 'SKU-1-S', options: { Size: 'Small' }, image: 'media-variant' })
    expect(result.rows[0].data.description).toHaveProperty('root')
  })

  it('defaults blank status and safely round-trips formula-like text', () => {
    const csv = serializeProductsToCSV([{ ...product, status: '', name: '=NotAFormula' }])
    expect(csv).toContain("'=NotAFormula")
    const result = parseProductCSV(csv, relations)
    expect(result.errors).toEqual([])
    expect(result.rows[0].data.status).toBe('draft')
    expect(result.rows[0].data.name).toBe('=NotAFormula')
  })

  it('rejects malformed input, duplicate SKUs, unsafe formulas, invalid values, and unknown relations', () => {
    const valid = serializeProductsToCSV([product])
    const duplicate = valid + valid.slice(valid.indexOf('\r\n') + 2)
    expect(parseProductCSV(duplicate, relations).errors[0].message).toContain('duplicate SKU')
    expect(parseProductCSV(valid.replace('Food,,English', '=CMD(),,English'), relations).errors[0].message).toContain('formula')
    expect(parseProductCSV(valid.replace(',active,', ',published,'), relations).errors[0].message).toContain('status')
    expect(parseProductCSV(valid.replace('brand-id', 'missing-brand'), relations).errors[0].message).toContain('unknown brand')
    expect(parseProductCSV('sku,bad\r\n1,2', relations).errors[0]).toMatchObject({ row: 1, field: 'csv' })
  })

  it('rejects unknown variant media references', () => {
    const csv = serializeProductsToCSV([product]).replace('media-variant', 'missing-media')
    expect(parseProductCSV(csv, relations).errors[0]).toMatchObject({ field: 'variants_json' })
    expect(parseProductCSV(csv, relations).errors[0].message).toContain('unknown variant 1 image')
  })

  it('produces a spreadsheet-safe downloadable error CSV', () => {
    expect(serializeProductCSVErrors([{ row: 3, sku: '=2+2', field: 'name_en', message: 'Bad, value' }]))
      .toBe('row,sku,field,error\r\n3,\'=2+2,name_en,"Bad, value"\r\n')
  })
})
