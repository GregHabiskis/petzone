import { parse } from 'csv-parse/sync'
import { buildEditorState, type SanitizedServerEditorConfig } from '@payloadcms/richtext-lexical'
import { normalizeProductDescription, normalizeProductPlainText } from './product-description'

export const PRODUCT_CSV_HEADERS = [
  'sku', 'slug', 'status', 'name_en', 'name_bn', 'description_en', 'description_bn',
  'short_description_en', 'short_description_bn',
  'price', 'compare_at_price', 'stock', 'weight_grams', 'brand', 'categories', 'pet_types',
  'image_ids', 'variants_json', 'ingredients_en', 'ingredients_bn', 'usage_en', 'usage_bn',
  'storage_en', 'storage_bn', 'safety_en', 'safety_bn', 'origin', 'prescription_required',
  'seo_title_en', 'seo_title_bn', 'seo_description_en', 'seo_description_bn', 'canonical',
] as const

export const PRODUCT_CSV_MAX_BYTES = 2 * 1024 * 1024
export const PRODUCT_CSV_MAX_ROWS = 2_000
export const PRODUCT_CSV_RELATION_DELIMITER = '|'

type RelationValue = string | number | { id?: string | number } | null | undefined
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ProductForCSV = Record<string, any>

function relationID(value: RelationValue): string {
  if (value == null) return ''
  if (typeof value === 'object') return value.id == null ? '' : String(value.id)
  return String(value)
}

function content(value: unknown): string {
  if (value == null) return ''
  return typeof value === 'string' ? value : JSON.stringify(value)
}

function spreadsheetSafe(value: string): string {
  return /^[\t\r\n ]*[=+\-@]/.test(value) ? `'${value}` : value
}

function quote(value: unknown): string {
  const text = spreadsheetSafe(content(value))
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

function rowFor(product: ProductForCSV): unknown[] {
  const details = product.details || {}
  const seo = product.seo || {}
  const variants = Array.isArray(product.variants) ? product.variants.map((variant: ProductForCSV) => ({
    name_en: variant.name ?? '',
    name_bn: '',
    sku: variant.sku ?? '',
    price: variant.price ?? null,
    compare_at_price: variant.compareAtPrice ?? null,
    stock: variant.stock ?? null,
    weight_grams: variant.weightGrams ?? product.weightGrams ?? null,
    options: variant.options ?? {},
    image_id: relationID(variant.image),
  })) : []
  return [
    product.sku, product.slug, product.status, product.name, '',
    product.description, '', product.shortDescription, '', product.price,
    product.compareAtPrice, product.stock, product.weightGrams, relationID(product.brand),
    (product.categories || []).map(relationID).join(PRODUCT_CSV_RELATION_DELIMITER),
    (product.petTypes || []).join(PRODUCT_CSV_RELATION_DELIMITER),
    (product.images || []).map(relationID).join(PRODUCT_CSV_RELATION_DELIMITER), JSON.stringify(variants),
    details.ingredients, '', details.usage,
    '', details.storage, '',
    details.safetyNote, '', details.origin,
    details.prescriptionRequired ? 'true' : 'false', seo.title, '',
    seo.description, '', seo.canonical,
  ]
}

export function serializeProductsToCSV(products: ProductForCSV[]): string {
  const rows = [...products].sort((a, b) => String(a.sku || '').localeCompare(String(b.sku || '')))
  return [PRODUCT_CSV_HEADERS.join(','), ...rows.map((product) => rowFor(product).map(quote).join(','))].join('\r\n') + '\r\n'
}

export type ProductCSVRelation = { id: string | number; names?: string[] }
export type ProductCSVRelations = {
  brands: ProductCSVRelation[]
  categories: ProductCSVRelation[]
  media: ProductCSVRelation[]
}
export type ProductCSVError = { row: number; sku?: string; field: string; message: string }
export type ParsedProductCSVRow = { row: number; sku: string; data: ProductForCSV }

const PET_TYPES = new Set(['Cat', 'Dog', 'Bird', 'Rabbit', 'Fish'])
const STATUSES = new Set(['draft', 'active', 'archived'])
const FORMULA = /^[\t\r\n ]*[=+\-@]/

function lexicalText(text: string, editorConfig?: SanitizedServerEditorConfig): unknown {
  if (!text) return null
  if (text.trimStart().startsWith('{')) {
    let parsed: unknown
    try { parsed = JSON.parse(text) } catch { throw new Error('must be valid rich-text JSON or plain text') }
    return editorConfig ? normalizeProductDescription(parsed, { editorConfig }) : parsed
  }
  if (editorConfig) return normalizeProductDescription(text, { editorConfig })
  return buildEditorState({ text })
}

export type ProductCSVParseOptions = {
  editorConfig?: SanitizedServerEditorConfig
}

function numberValue(value: string, options: { required?: boolean; integer?: boolean; min?: number }, field: string): number | null {
  if (!value.trim()) {
    if (options.required) throw new Error(`${field} is required`)
    return null
  }
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || (options.integer && !Number.isInteger(parsed)) || (options.min != null && parsed < options.min)) {
    throw new Error(`${field} must be ${options.integer ? 'an integer' : 'a number'}${options.min != null ? ` of at least ${options.min}` : ''}`)
  }
  return parsed
}

function split(value: string): string[] {
  return value ? value.split(PRODUCT_CSV_RELATION_DELIMITER).map((item) => item.trim()).filter(Boolean) : []
}

function relation(value: string, available: ProductCSVRelation[], field: string): string | number {
  const wanted = value.trim().toLocaleLowerCase()
  const matches = available.filter((item) => String(item.id).toLocaleLowerCase() === wanted || item.names?.some((name) => name.trim().toLocaleLowerCase() === wanted))
  if (matches.length === 0) throw new Error(`unknown ${field} "${value}"`)
  if (matches.length > 1) throw new Error(`ambiguous ${field} "${value}"`)
  return matches[0].id
}

function variantOptions(value: unknown, index: number): Record<string, string> {
  if (value == null || value === '') return {}
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error(`variant ${index + 1} options must be an object`)
  const options: Record<string, string> = {}
  for (const [name, option] of Object.entries(value)) {
    if (!name.trim() || typeof option !== 'string' || !option.trim()) throw new Error(`variant ${index + 1} options must contain non-empty text values`)
    options[name.trim()] = option.trim()
  }
  return options
}

function variantsValue(value: string, parentWeight: number, media: ProductCSVRelation[]): ProductForCSV[] {
  let variants: unknown
  try { variants = JSON.parse(value || '[]') } catch { throw new Error('variants_json must be valid JSON') }
  if (!Array.isArray(variants)) throw new Error('variants_json must be an array')
  return variants.map((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error(`variant ${index + 1} must be an object`)
    const variant = entry as ProductForCSV
    const name = String(variant.name_en ?? '').trim()
    const sku = String(variant.sku ?? '').trim()
    if (!name) throw new Error(`variant ${index + 1} name_en is required`)
    if (!sku) throw new Error(`variant ${index + 1} SKU is required`)
    const price = numberValue(String(variant.price ?? ''), { required: true, min: 0 }, `variant ${index + 1} price`)
    const compareAtPrice = numberValue(String(variant.compare_at_price ?? ''), { min: 0 }, `variant ${index + 1} compare_at_price`)
    const stock = numberValue(String(variant.stock ?? ''), { required: true, integer: true, min: 0 }, `variant ${index + 1} stock`)
    const weightGrams = numberValue(String(variant.weight_grams ?? parentWeight), { required: true, integer: true, min: 1 }, `variant ${index + 1} weight_grams`)
    if (compareAtPrice != null && price != null && compareAtPrice < price) throw new Error(`variant ${index + 1} compare_at_price must be at least its price`)
    const imageValue = String(variant.image_id ?? '').trim()
    const image = imageValue ? relation(imageValue, media, `variant ${index + 1} image`) : null
    return { name, sku, price, compareAtPrice, stock, weightGrams, options: variantOptions(variant.options, index), image }
  })
}

function rejectFormula(record: Record<string, string>): void {
  const numeric = new Set(['price', 'compare_at_price', 'stock', 'weight_grams'])
  for (const [field, value] of Object.entries(record)) {
    if (!numeric.has(field) && FORMULA.test(value)) throw new Error(`${field} contains a spreadsheet formula prefix`)
  }
}

function restoreSpreadsheetSafeValues(record: Record<string, string>): void {
  for (const field of Object.keys(record)) {
    const value = record[field]
    if (value.startsWith("'") && FORMULA.test(value.slice(1))) record[field] = value.slice(1)
  }
}

function validationField(message: string): string {
  const exact = PRODUCT_CSV_HEADERS.find((field) => message.startsWith(field) || message.includes(`${field} `))
  if (exact) return exact
  if (message.includes('SKU')) return 'sku'
  if (message.includes('pet type')) return 'pet_types'
  if (message.includes('brand')) return 'brand'
  if (message.includes('category')) return 'categories'
  if (message.includes('variant') || message.includes('image_id')) return 'variants_json'
  if (message.includes('media') || message.includes('image_ids')) return 'image_ids'
  return 'row'
}

export function parseProductCSV(input: string | Buffer, relations: ProductCSVRelations, options: ProductCSVParseOptions = {}): { rows: ParsedProductCSVRow[]; errors: ProductCSVError[] } {
  const source = (Buffer.isBuffer(input) ? input.toString('utf8') : input).replace(/^\uFEFF/, '')
  let records: Record<string, string>[]
  try {
    records = parse(source, { columns: (headers: string[]) => {
      if (headers.length !== PRODUCT_CSV_HEADERS.length || headers.some((header, index) => header !== PRODUCT_CSV_HEADERS[index])) {
        throw new Error(`headers must exactly match: ${PRODUCT_CSV_HEADERS.join(',')}`)
      }
      return headers
    }, bom: true, skip_empty_lines: true, relax_column_count: false, trim: false })
  } catch (error) {
    return { rows: [], errors: [{ row: 1, field: 'csv', message: error instanceof Error ? error.message : 'Malformed CSV' }] }
  }
  if (records.length > PRODUCT_CSV_MAX_ROWS) return { rows: [], errors: [{ row: 1, field: 'csv', message: `CSV exceeds ${PRODUCT_CSV_MAX_ROWS} data rows` }] }

  const rows: ParsedProductCSVRow[] = []
  const errors: ProductCSVError[] = []
  const seen = new Set<string>()
  records.forEach((record, index) => {
    const row = index + 2
    let sku = record.sku.trim()
    try {
      rejectFormula(record)
      restoreSpreadsheetSafeValues(record)
      sku = record.sku.trim()
      if (!sku) throw new Error('sku is required')
      const normalizedSKU = sku.toLocaleLowerCase()
      if (seen.has(normalizedSKU)) throw new Error(`duplicate SKU "${sku}" in CSV`)
      seen.add(normalizedSKU)
      if (!record.slug.trim()) throw new Error('slug is required')
      if (!record.name_en.trim()) throw new Error('name_en is required')
      const status = record.status.trim() || 'draft'
      if (!STATUSES.has(status)) throw new Error('status must be draft, active, or archived')
      const petTypes = split(record.pet_types)
      const invalidPet = petTypes.find((pet) => !PET_TYPES.has(pet))
      if (invalidPet) throw new Error(`unknown pet type "${invalidPet}"`)
      const brand = relation(record.brand, relations.brands, 'brand')
      const categories = split(record.categories).map((item) => relation(item, relations.categories, 'category'))
      const images = split(record.image_ids).map((item) => relation(item, relations.media, 'media'))
      if (!images.length) throw new Error('image_ids requires at least one existing media ID')
      const weightGrams = numberValue(record.weight_grams, { required: true, integer: true, min: 1 }, 'weight_grams') as number
      const variants = variantsValue(record.variants_json, weightGrams, relations.media)
      for (const variant of variants) {
        const normalizedVariantSKU = String(variant.sku).toLocaleLowerCase()
        if (seen.has(normalizedVariantSKU)) throw new Error(`duplicate SKU "${variant.sku}" in CSV`)
        seen.add(normalizedVariantSKU)
      }
      const data: ProductForCSV = {
        sku, slug: record.slug.trim(), status, name: record.name_en,
        description: lexicalText(record.description_en, options.editorConfig),
        shortDescription: normalizeProductPlainText(record.short_description_en),
        price: numberValue(record.price, { required: true, min: 0 }, 'price'),
        compareAtPrice: numberValue(record.compare_at_price, { min: 0 }, 'compare_at_price'),
        stock: numberValue(record.stock, { required: true, integer: true, min: 0 }, 'stock'),
        weightGrams,
        brand, categories, petTypes, images, variants,
        details: {
          ingredients: lexicalText(record.ingredients_en, options.editorConfig),
          usage: lexicalText(record.usage_en, options.editorConfig),
          storage: lexicalText(record.storage_en, options.editorConfig),
          safetyNote: record.safety_en, origin: record.origin,
          prescriptionRequired: ['true', '1', 'yes'].includes(record.prescription_required.toLowerCase()),
        },
        seo: { title: record.seo_title_en, description: record.seo_description_en, canonical: record.canonical },
      }
      if (record.prescription_required && !['true', 'false', '1', '0', 'yes', 'no'].includes(record.prescription_required.toLowerCase())) throw new Error('prescription_required must be true or false')
      rows.push({ row, sku, data })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid row'
      errors.push({ row, sku: sku || undefined, field: validationField(message), message })
    }
  })
  return { rows, errors }
}

export function serializeProductCSVErrors(errors: ProductCSVError[]): string {
  return ['row,sku,field,error', ...errors.map((error) => [error.row, error.sku || '', error.field, error.message].map(quote).join(','))].join('\r\n') + '\r\n'
}
