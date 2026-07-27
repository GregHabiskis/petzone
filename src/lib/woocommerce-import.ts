import { parse } from 'csv-parse/sync'

export type WooProductType = 'simple' | 'variable' | 'variation'

export interface WooSourceRecord {
  id: string
  type: WooProductType
  fields: Record<string, string>
  physicalLine: number
  recovered: boolean
}

export interface WooProductGroup {
  product: WooSourceRecord
  effectiveType: 'simple' | 'variable'
  variants: WooSourceRecord[]
}

export interface WooParseResult {
  headers: string[]
  records: WooSourceRecord[]
  recoveredRecordCount: number
  ignoredFragmentCount: number
}

const RECORD_START = /^\d+,(?:simple|variable|variation),/
const REQUIRED_HEADERS = ['ID', 'Type', 'Name', 'Sale price', 'Regular price', 'Images', 'Parent']

function parseRows(csv: string): string[][] {
  return parse(csv, {
    bom: true,
    relax_column_count: true,
    relax_quotes: true,
    skip_empty_lines: false,
  }) as string[][]
}

function recoverFragmentedRow(rows: string[][], headers: string[]): string[] {
  const first = rows[0]
  const last = rows.at(-1)!
  const taxColumn = headers.indexOf('Tax status')
  const taxInLast = last.findIndex((value) => value === 'taxable' || value === 'none')
  if (taxColumn < 0 || taxInLast < 0) throw new Error(`Cannot realign malformed WooCommerce record ${first[0] ?? ''}`)

  const brokenColumn = first.length < headers.length ? first.length - 1 : headers.indexOf('Description')
  if (brokenColumn < 0 || brokenColumn >= taxColumn) throw new Error(`Cannot identify malformed field in WooCommerce record ${first[0] ?? ''}`)

  const recovered = Array<string>(headers.length).fill('')
  for (let index = 0; index < brokenColumn; index += 1) recovered[index] = first[index] ?? ''

  const fragments = rows.map((row, index) => {
    if (index === 0) return row[brokenColumn] ?? ''
    const suffixColumnsBeforeTax = taxColumn - brokenColumn - 1
    const end = index === rows.length - 1
      ? Math.max(taxInLast - suffixColumnsBeforeTax, 1)
      : row.findLastIndex(Boolean) + 1
    return row.slice(0, Math.max(end, 1)).join(',')
  })
  recovered[brokenColumn] = fragments.join('\n')

  for (let index = 0; index < headers.length - taxColumn; index += 1) {
    recovered[taxColumn + index] = last[taxInLast + index] ?? ''
  }
  return recovered
}

export function parseWooCommerceCSV(csv: string): WooParseResult {
  if (!csv.trim()) throw new Error('WooCommerce CSV is empty')
  const physicalLines = csv.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/)
  const headerRows = parseRows(physicalLines[0] ?? '')
  if (headerRows.length !== 1) throw new Error('WooCommerce CSV header is invalid')
  const headers = headerRows[0]
  if (new Set(headers).size !== headers.length) throw new Error('WooCommerce CSV contains duplicate headers')
  for (const header of REQUIRED_HEADERS) {
    if (!headers.includes(header)) throw new Error(`WooCommerce CSV is missing required header: ${header}`)
  }

  const starts: number[] = []
  physicalLines.forEach((line, index) => {
    if (RECORD_START.test(line)) starts.push(index)
  })
  if (!starts.length) throw new Error('WooCommerce CSV contains no product records')

  const seenIDs = new Set<string>()
  let recoveredRecordCount = 0
  let ignoredFragmentCount = 0
  const records = starts.map((start, index): WooSourceRecord => {
    const parsed = parseRows(physicalLines.slice(start, starts[index + 1] ?? physicalLines.length).join('\n'))
    if (!parsed.length) throw new Error(`WooCommerce record at physical line ${start + 1} is empty`)
    let values = parsed[0]
    const recovered = parsed.length > 1
    if (recovered) {
      recoveredRecordCount += 1
      ignoredFragmentCount += parsed.length - 1
      values = recoverFragmentedRow(parsed, headers)
    } else if (values.length < headers.length) {
      values = [...values, ...Array<string>(headers.length - values.length).fill('')]
    }
    if (values.length !== headers.length) {
      throw new Error(`WooCommerce record ${values[0] ?? ''} has ${values.length} columns; expected ${headers.length}`)
    }

    const fields = Object.fromEntries(headers.map((header, fieldIndex) => [header, values[fieldIndex] ?? '']))
    const id = fields.ID
    const type = fields.Type as WooProductType
    if (!/^\d+$/.test(id) || !['simple', 'variable', 'variation'].includes(type)) {
      throw new Error(`Invalid WooCommerce identity at physical line ${start + 1}`)
    }
    if (seenIDs.has(id)) throw new Error(`Duplicate WooCommerce ID: ${id}`)
    seenIDs.add(id)
    return { id, type, fields, physicalLine: start + 1, recovered }
  })

  return { headers, records, recoveredRecordCount, ignoredFragmentCount }
}

export function groupWooProducts(records: WooSourceRecord[]): WooProductGroup[] {
  const byID = new Map(records.map((record) => [record.id, record]))
  const variantsByParent = new Map<string, WooSourceRecord[]>()
  for (const record of records) {
    if (record.type !== 'variation') continue
    const parentID = record.fields.Parent.match(/^(?:id:)?(\d+)$/)?.[1]
    if (!parentID || byID.get(parentID)?.type !== 'variable') {
      throw new Error(`Variation ${record.id} has invalid parent: ${record.fields.Parent}`)
    }
    variantsByParent.set(parentID, [...(variantsByParent.get(parentID) ?? []), record])
  }
  return records.filter((record) => record.type !== 'variation').map((product) => {
    const variants = variantsByParent.get(product.id) ?? []
    return { product, effectiveType: variants.length ? 'variable' : 'simple', variants }
  })
}

function positiveNumber(value: unknown): number | undefined {
  if (value == null || value === '') return undefined
  const parsed = Number(String(value).trim())
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined
}

export function deriveWooPrice(saleValue: unknown, regularValue: unknown): { price?: number; compareAtPrice?: number } {
  const sale = positiveNumber(saleValue)
  const regular = positiveNumber(regularValue)
  if (sale != null) return { price: sale, compareAtPrice: regular != null && regular > sale ? regular : undefined }
  return { price: regular }
}

export function workbookFallbackPrice(columnD: unknown, columnE: unknown): number | undefined {
  return positiveNumber(columnE) ?? (positiveNumber(columnD) == null ? undefined : positiveNumber(columnD)! + 50)
}

function grams(amount: number, unit: string): number {
  const normalized = unit.toLowerCase()
  if (normalized === 'kg') return Math.round(amount * 1000)
  if (normalized === 'mg') return Math.max(1, Math.round(amount / 1000))
  return Math.round(amount)
}

export function inferWeightGrams(text: string): number | undefined {
  const normalized = text
    .replace(/,/g, '')
    .replace(/kilograms?/gi, 'kg')
    .replace(/grams?/gi, 'g')
    .replace(/gms?/gi, 'g')
  const amount = '(\\d+(?:\\.\\d+)?)'
  const unit = '(kg|g|mg)'

  const amountFirst = normalized.match(new RegExp(`${amount}\\s*${unit}\\s*(?:x|×|\\*)\\s*(\\d+)`, 'i'))
  if (amountFirst) return grams(Number(amountFirst[1]) * Number(amountFirst[3]), amountFirst[2])
  const countFirst = normalized.match(new RegExp(`(\\d+)\\s*(?:(?:pieces?|pcs|sachets?|packs?)\\s*)?(?:x|×|\\*)\\s*${amount}\\s*${unit}`, 'i'))
  if (countFirst) return grams(Number(countFirst[1]) * Number(countFirst[2]), countFirst[3])

  const netWeight = normalized.match(new RegExp(`(?:net\\s*(?:wt|weight)|weight|pack(?:age)?\\s*(?:size)?)\\s*:?\\s*${amount}\\s*${unit}`, 'i'))
  if (netWeight) return grams(Number(netWeight[1]), netWeight[2])
  const firstWeight = normalized.match(new RegExp(`${amount}\\s*${unit}\\b`, 'i'))
  if (firstWeight) return grams(Number(firstWeight[1]), firstWeight[2])

  const millilitres = normalized.match(new RegExp(`${amount}\\s*(?:ml|millilitres?|milliliters?)\\b`, 'i'))
  if (millilitres) return Math.round(Number(millilitres[1]))
  const litres = normalized.match(new RegExp(`${amount}\\s*(?:l|litres?|liters?)\\b`, 'i'))
  if (litres) {
    const density = /tofu\s+(?:cat\s+)?litter/i.test(normalized)
      ? 400
      : /(?:bentonite|clumping|cat\s*litter|kitty\s*litter)/i.test(normalized) ? 780 : 1000
    return Math.round(Number(litres[1]) * density)
  }
  return undefined
}

export function productImageURLToRelativePath(imageURL: string): string {
  let url: URL
  try {
    url = new URL(imageURL)
  } catch {
    throw new Error(`Invalid product image URL: ${imageURL}`)
  }
  const marker = '/wp-content/uploads/'
  const markerIndex = url.pathname.indexOf(marker)
  if (!['http:', 'https:'].includes(url.protocol) || markerIndex < 0) {
    throw new Error(`Product image URL is outside WordPress uploads: ${imageURL}`)
  }
  const relativePath = decodeURIComponent(url.pathname.slice(markerIndex + marker.length))
  if (!relativePath || relativePath.startsWith('/') || relativePath.split('/').includes('..')) {
    throw new Error(`Unsafe product image path: ${relativePath}`)
  }
  return relativePath
}

export function productImagePaths(record: WooSourceRecord): string[] {
  const images = record.fields.Images.trim()
  return images ? images.split(/,\s*/).filter(Boolean).map(productImageURLToRelativePath) : []
}

export function plainTextFromHTML(value: string): string {
  return value
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
