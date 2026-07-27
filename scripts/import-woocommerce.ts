import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import readXlsxFile from 'read-excel-file/node'
import { parse } from 'csv-parse/sync'
import { commitTransaction, createLocalReq, getPayload, initTransaction, killTransaction, type PayloadRequest } from 'payload'
import config from '../src/payload.config'
import {
  deriveWooPrice,
  groupWooProducts,
  inferWeightGrams,
  parseWooCommerceCSV,
  plainTextFromHTML,
  productImagePaths,
  workbookFallbackPrice,
  type WooSourceRecord,
} from '../src/lib/woocommerce-import'

const SOURCE_ROOT = '/home/jimmy/Projects/0Petzone-product-import'
const LEGACY_ROOT = '/home/jimmy/Projects/0-PetZone-Website-Redesign'
const WOO_CSV = join(SOURCE_ROOT, 'PetZone-Woocommerce-Product-Export-20-7-2026.csv')
const WORKBOOK = join(SOURCE_ROOT, 'product_prices.xlsx')
const URL_CSV = join(LEGACY_ROOT, 'URLs/Exported-all-urls-via-WP-URL-Export-Plugin.csv')
const MEDIA_ROOT = join(LEGACY_ROOT, 'Media')
const DEFAULT_REPORT = join(SOURCE_ROOT, 'payload-import-audit.json')

type WorkbookCell = string | number | boolean | Date | null
type WorkbookRow = { name: string; sku?: string; columnD?: number; columnE?: number }
type PriceResolution = { price?: number; compareAtPrice?: number; source: string }
type WeightResolution = { grams?: number; source: string }
type ResolvedVariant = {
  wooID: string
  name: string
  options: Record<string, string>
  sku: string
  price: number
  compareAtPrice?: number
  stock: number
  weightGrams: number
  imagePath?: string
  priceSource: string
  weightSource: string
}
type ResolvedProduct = {
  wooID: string
  name: string
  slug: string
  canonical?: string
  sku: string
  productType: 'simple' | 'variable'
  description: string
  shortDescription: string
  brand: string
  categories: string[]
  petTypes: Array<'Cat' | 'Dog' | 'Bird' | 'Rabbit' | 'Fish'>
  imagePaths: string[]
  price: number
  compareAtPrice?: number
  stock: number
  weightGrams: number
  attributes?: Record<string, string[]>
  variants: ResolvedVariant[]
  featured: boolean
  status: 'active' | 'draft'
  priceSource: string
  weightSource: string
  fields: Record<string, string>
}

const MIME_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
}

const BRAND_OVERRIDES: Record<string, string> = {
  'coziecat': 'Cozie Cat',
  'felix, pethex, purina': 'Felix',
  'me-o, skin+': 'Me-O',
  'o’cat': "O'Cat",
  'reflex+': 'Reflex Plus',
  'reflex plus': 'Reflex Plus',
}

const KNOWN_BRANDS = [
  'ACI', 'Amna', 'Bellotta', 'Bengal', 'Bioline', 'Bonacibo', 'Bonnie', 'Captain Meow',
  'Cat Star', "Cat's Way", 'Cature', 'Clean+', 'Cozie Cat', 'DR. PETZ', 'Diamond',
  'Drools', 'Easy Breath', 'Easy Scoop', 'Eco+', 'Enrich', 'Faenbei', 'Felicia', 'Felix',
  'Fipronil', 'Fouzan', 'Free Max+', 'Gibo', 'Haisenpet', 'Haosen', 'Hello Cat', 'Himalaya',
  'Himax', 'Jungle', 'Kandy', 'Kaniva', 'Kat', 'Kennel', 'Kitchen Flavor', 'LAMito',
  'Lazy Lady', 'Me-O', 'Mercy', 'Micho', 'Miratorg', 'Mito', 'Mr. Bobaa', 'NatureBridge',
  'Nekko', 'Osaka', "O'Cat", 'PANI', 'Paw Paw', 'Paws', 'PetMetro', 'PetMe', 'Prama',
  'Proline', 'PurePet', 'Reflex Plus', 'Royal Canin', 'Royalist', 'Savavet', 'Shifaa',
  'SmartCat', 'SmartHeart', 'Trendline', 'Truly', 'Wanpy', 'Whiskas', 'Whiskers2Tail',
]

const PRICE_OVERRIDES: Record<string, { price: number; compareAtPrice?: number; source: string }> = {
  '7502': { price: 76, compareAtPrice: 88, source: 'researched_exact_osaka_100g' },
  '8009': { price: 450, source: 'workbook_matching_bengal_waterless_spray' },
  '8553': { price: 2000, source: 'researched_exact_carrier' },
  '8788': { price: 600, source: 'researched_lazy_lady_10l' },
  '8789': { price: 600, source: 'researched_lazy_lady_10l' },
  '8801': { price: 3200, source: 'researched_exact_pet_tent' },
  '8851': { price: 4500, source: 'researched_exact_royal_canin_2kg' },
}

const WEIGHT_OVERRIDES: Record<string, { grams: number; source: string }> = {
  '6098': { grams: 200, source: 'standard_cat_harness' },
  '6469': { grams: 25, source: 'title_pack_total' },
  '8009': { grams: 300, source: 'researched_standard_250ml_spray_shipping_weight' },
  '6695': { grams: 2400, source: 'tofu_litter_density_400g_per_litre' },
  '6696': { grams: 2400, source: 'tofu_litter_density_400g_per_litre' },
  '6697': { grams: 2400, source: 'tofu_litter_density_400g_per_litre' },
  '6698': { grams: 2400, source: 'tofu_litter_density_400g_per_litre' },
  '6699': { grams: 2400, source: 'tofu_litter_density_400g_per_litre' },
  '7539': { grams: 2800, source: 'tofu_litter_density_400g_per_litre' },
  '8527': { grams: 150, source: 'standard_cat_grass_kit' },
  '8553': { grams: 890, source: 'description_exact_item_weight' },
  '8556': { grams: 50, source: 'standard_lightweight_cat_collar' },
  '8564': { grams: 200, source: 'standard_cat_grass_kit_with_box' },
  '8568': { grams: 300, source: 'corrected_decorative_harness_weight' },
  '8570': { grams: 400, source: 'researched_exact_pet_tent' },
  '8571': { grams: 3000, source: 'standard_large_enclosed_litter_box' },
  '8578': { grams: 500, source: 'standard_litter_mat' },
  '8585': { grams: 500, source: 'standard_flat_corrugated_scratcher' },
  '8591': { grams: 800, source: 'standard_tunnel_toy_bundle' },
  '8598': { grams: 50, source: 'standard_lightweight_cat_collar' },
  '8631': { grams: 500, source: 'standard_multitier_tower_toy' },
  '8645': { grams: 150, source: 'standard_grooming_accessory' },
  '8687': { grams: 1000, source: 'standard_carrier' },
  '8702': { grams: 500, source: 'matching_jungle_junior_variant' },
  '8729': { grams: 3000, source: 'standard_large_enclosed_litter_box' },
  '8731': { grams: 3000, source: 'standard_large_enclosed_litter_box' },
  '8715': { grams: 1000, source: 'workbook_sku_exact_1kg' },
  '8716': { grams: 370, source: 'workbook_sku_exact_370g' },
  '8762': { grams: 15, source: 'researched_exact_taipet_sachet' },
  '8786': { grams: 50, source: 'researched_standard_single_pee_pad' },
  '8788': { grams: 7800, source: 'user_rule_bentonite_10l' },
  '8789': { grams: 7800, source: 'user_rule_bentonite_10l' },
  '8795': { grams: 130, source: 'researched_120_wipe_comparator' },
  '8797': { grams: 50, source: 'researched_standard_pet_hat' },
  '8801': { grams: 400, source: 'researched_exact_pet_tent' },
  '8802': { grams: 400, source: 'researched_exact_pet_tent' },
  '8803': { grams: 400, source: 'researched_exact_pet_tent' },
  '8816': { grams: 3000, source: 'standard_large_enclosed_litter_box' },
  '8827': { grams: 450, source: 'corrected_grooming_helmet_decimal' },
  '8825': { grams: 1200, source: 'workbook_sku_exact_1_2kg' },
  '8826': { grams: 400, source: 'workbook_sku_exact_400g' },
  '8828': { grams: 1000, source: 'workbook_sku_exact_1kg' },
  '8829': { grams: 1000, source: 'workbook_sku_exact_1kg' },
  '8852': { grams: 2000, source: 'workbook_sku_exact_2kg' },
  '8855': { grams: 2000, source: 'workbook_sku_exact_2kg' },
  '8856': { grams: 15000, source: 'workbook_sku_exact_15kg' },
  '8857': { grams: 2000, source: 'workbook_sku_exact_2kg' },
  '8858': { grams: 2000, source: 'workbook_sku_exact_2kg' },
  '8859': { grams: 2000, source: 'price_and_product_family_2kg' },
  '8862': { grams: 800, source: 'standard_curved_corrugated_scratcher' },
  '8890': { grams: 60, source: 'description_multipack_total' },
  '8900': { grams: 500, source: 'standard_multitier_tower_toy' },
  '8902': { grams: 500, source: 'standard_cooling_water_mat' },
  '8903': { grams: 50, source: 'standard_lightweight_cat_collar' },
  '8911': { grams: 100, source: 'standard_dental_kit' },
  '8912': { grams: 800, source: 'standard_curved_corrugated_scratcher' },
  '8914': { grams: 1000, source: 'workbook_sku_exact_1kg' },
  '8915': { grams: 1000, source: 'workbook_sku_exact_1kg' },
  '8916': { grams: 1000, source: 'workbook_sku_exact_1kg' },
  '8917': { grams: 1000, source: 'workbook_sku_exact_1kg' },
  '8913': { grams: 890, source: 'duplicate_exact_carrier_weight' },
  '8929': { grams: 350, source: 'description_exact_total_weight' },
  '8944': { grams: 500, source: 'standard_cooling_water_mat' },
}

function normalized(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ')
}

function slugify(value: string): string {
  return normalized(value).replaceAll(' ', '-').slice(0, 180)
}

function unique<T>(items: T[]): T[] {
  return [...new Set(items)]
}

function numberCell(value: WorkbookCell): number | undefined {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined
}

async function workbookRows(): Promise<WorkbookRow[]> {
  const rows = await readXlsxFile(WORKBOOK) as WorkbookCell[][]
  return rows.slice(1).map((row) => ({
    name: String(row[0] ?? '').trim(),
    sku: row[1] == null ? undefined : String(row[1]).trim(),
    columnD: numberCell(row[3]),
    columnE: numberCell(row[4]),
  })).filter((row) => row.name)
}

function workbookIndex(rows: WorkbookRow[]) {
  const byName = new Map<string, WorkbookRow[]>()
  const bySKU = new Map<string, WorkbookRow>()
  for (const row of rows) {
    const name = normalized(row.name)
    byName.set(name, [...(byName.get(name) ?? []), row])
    if (row.sku) bySKU.set(row.sku.toLowerCase(), row)
  }
  return { rows, byName, bySKU }
}

function workbookMatch(name: string, sku: string, index: ReturnType<typeof workbookIndex>): WorkbookRow | undefined {
  if (sku && index.bySKU.has(sku.toLowerCase())) return index.bySKU.get(sku.toLowerCase())
  const exact = index.byName.get(normalized(name))
  if (exact?.length === 1) return exact[0]

  const words = new Set(normalized(name).split(' ').filter((word) => word.length > 2))
  let best: { row: WorkbookRow; score: number } | undefined
  let tied = false
  for (const row of index.rows) {
    const candidate = new Set(normalized(row.name).split(' ').filter((word) => word.length > 2))
    if (words.values().next().value !== candidate.values().next().value) continue
    const common = [...words].filter((word) => candidate.has(word)).length
    const score = common / Math.max(words.size, candidate.size, 1)
    if (score > (best?.score ?? 0)) {
      best = { row, score }
      tied = false
    } else if (score === best?.score) {
      tied = true
    }
  }
  return best && best.score >= 0.75 && !tied ? best.row : undefined
}

function resolvePrice(record: WooSourceRecord, workbook?: WorkbookRow): PriceResolution {
  const override = PRICE_OVERRIDES[record.id]
  if (override) return override
  const woo = deriveWooPrice(record.fields['Sale price'], record.fields['Regular price'])
  if (woo.price != null) return { ...woo, source: woo.compareAtPrice == null ? 'woocommerce_regular' : 'woocommerce_sale' }
  const fallback = workbookFallbackPrice(workbook?.columnD, workbook?.columnE)
  return fallback == null
    ? { source: 'unresolved' }
    : { price: fallback, source: workbook?.columnE != null ? 'workbook_column_e' : 'workbook_column_d_plus_50' }
}

function explicitWeight(record: WooSourceRecord): WeightResolution | undefined {
  const kg = Number(record.fields['Weight (kg)'])
  return Number.isFinite(kg) && kg > 0 ? { grams: Math.round(kg * 1000), source: 'woocommerce_weight' } : undefined
}

function standardWeight(text: string): WeightResolution | undefined {
  const value = text.toLowerCase()
  const accessoryNoun = /\b(?:bowl|feeder|toy|bell|carrier|bag|mat|pad)\b/.test(value)
  if (!accessoryNoun && /\b(?:cat|dog|bird|fish|rabbit|pet)\s+(?:food|treat)\b|\bdry pet food\b|\bwet (?:cat|dog) food\b/.test(value)) return undefined
  if (/\blitter\b/.test(value) && !/\b(?:tray|box|toilet|scoop|shovel|mat)\b/.test(value)) return undefined
  const rules: Array<[RegExp, number, string]> = [
    [/\b(?:electronic|electric|automatic|rechargeable)\b.*\b(?:wand|stick|teaser)\b|\b(?:wand|stick|teaser)\b.*\b(?:electronic|electric|automatic|rechargeable)\b/, 150, 'standard_electronic_wand'],
    [/\b(?:wood|wooden|reinforced|sturdy)\b.*\b(?:wand|stick|teaser)\b|\b(?:wand|stick|teaser)\b.*\b(?:wood|wooden|reinforced|sturdy)\b/, 70, 'standard_sturdy_wand'],
    [/\b(?:wand|stick|teaser)\b|\bfeather toy\b/, 40, 'standard_simple_wand'],
    [/\b(?:cat tree|cat tower|pet furniture|wooden house)\b/, 5000, 'standard_pet_furniture'],
    [/\b(?:cage|playpen|pet kennel)\b/, 3000, 'standard_cage'],
    [/\b(?:scratcher|scratching post|scratch board)\b/, 2000, 'standard_scratcher'],
    [/\b(?:carrier|carry bag|backpack)\b/, 1000, 'standard_carrier'],
    [/\b(?:fountain|automatic feeder)\b/, 1000, 'standard_feeder'],
    [/\b(?:litter tray|litter box|cat toilet)\b/, 700, 'standard_litter_tray'],
    [/\b(?:bed|mattress|pet house|tent|blanket)\b/, 800, 'standard_bedding'],
    [/\b(?:mat|training pad)\b/, 500, 'standard_mat'],
    [/\b(?:stainless|steel)\b.*\b(?:bowl|plate|feeder)\b|\b(?:bowl|plate|feeder)\b.*\b(?:stainless|steel)\b/, 350, 'standard_steel_bowl'],
    [/\b(?:bowl|plate|feeder)\b/, 250, 'standard_bowl'],
    [/\b(?:poop bag|waste bag)\b/, 200, 'standard_waste_bags'],
    [/\b(?:dress|shirt|costume|clothing|jacket|sweater|hoodie)\b/, 150, 'standard_pet_clothing'],
    [/\b(?:collar|harness|leash|belt|muzzle)\b/, 150, 'standard_wearable'],
    [/\b(?:brush|comb|grooming glove|deshedding)\b/, 120, 'standard_grooming_tool'],
    [/\b(?:litter scoop|shovel)\b/, 100, 'standard_litter_scoop'],
    [/\b(?:nail clipper|scissor|cutter)\b/, 80, 'standard_small_tool'],
    [/\b(?:ball|toy mouse|mouse toy|plush toy|chew toy|rubber toy|ring bell|dinner bell)\b/, 80, 'standard_small_toy'],
    [/\b(?:tablet|capsule|medicine|medication|deworm|drops?|ointment|cream|powder|supplement|vitamin)\b/, 50, 'standard_medicine'],
    [/\b(?:toothbrush|finger brush)\b/, 50, 'standard_toothbrush'],
    [/\b(?:accessories|accessory|toy)\b/, 200, 'standard_accessory'],
  ]
  const match = rules.find(([pattern]) => pattern.test(value))
  return match ? { grams: match[1], source: match[2] } : undefined
}

function resolveWeight(record: WooSourceRecord, context: string, workbook?: WorkbookRow): WeightResolution {
  const override = WEIGHT_OVERRIDES[record.id]
  if (override) return override
  const explicit = explicitWeight(record)
  if (explicit) return explicit
  const descriptions = `${record.fields.Name} ${plainTextFromHTML(record.fields['Short description'] ?? '')} ${plainTextFromHTML(record.fields.Description ?? '')}`
  const multipack = descriptions.match(/\d+(?:\.\d+)?\s*(?:kg|g)\s*(?:x|×|\*)\s*\d+|\d+\s*(?:(?:pieces?|pcs|sachets?|packs?)\s*)?(?:x|×|\*)\s*\d+(?:\.\d+)?\s*(?:kg|g)/i)?.[0]
  const multipackWeight = multipack ? inferWeightGrams(multipack) : undefined
  if (multipackWeight != null) return { grams: multipackWeight, source: 'description_multipack' }
  const title = inferWeightGrams(record.fields.Name)
  if (title != null) return { grams: title, source: 'title' }
  const shortDescription = inferWeightGrams(plainTextFromHTML(record.fields['Short description'] ?? ''))
  if (shortDescription != null) return { grams: shortDescription, source: 'short_description' }
  const description = plainTextFromHTML(record.fields.Description ?? '')
  const labelledDescription = description.match(/(?:net\s*(?:wt|weight)|package\s*size|pack\s*size|weight)\s*:?\s*\d+(?:\.\d+)?\s*(?:kg|g|ml|l)\b/i)?.[0]
  const labelled = labelledDescription ? inferWeightGrams(labelledDescription) : undefined
  if (labelled != null) return { grams: labelled, source: 'labelled_description' }
  const workbookWeight = workbook ? inferWeightGrams(workbook.name) : undefined
  if (workbookWeight != null) return { grams: workbookWeight, source: 'workbook_name' }
  const contextualWeight = inferWeightGrams(context)
  if (contextualWeight != null) return { grams: contextualWeight, source: 'variant_options' }
  return standardWeight(`${record.fields.Name} ${context}`) ?? { source: 'unresolved' }
}

function stock(record: WooSourceRecord): number {
  const source = record.fields.Stock.trim()
  const parsed = Number(source)
  if (source && Number.isInteger(parsed) && parsed >= 0) return parsed
  return record.fields['In stock?'].trim() === '1' ? 25 : 0
}

function categoryPaths(value: string): string[][] {
  return value.split(',').map((entry) => entry.split(/\s*>\s*/).map((part) => part.trim()).filter(Boolean)).filter((path) => path.length)
}

function categories(record: WooSourceRecord): string[] {
  return unique(categoryPaths(record.fields.Categories ?? '')
    .filter((path) => path[0].toLowerCase() !== 'brands')
    .map((path) => path.at(-1)!)
    .filter((name) => !['cat', 'dog', 'bird', 'rabbit', 'fish'].includes(name.toLowerCase())))
}

function brand(record: WooSourceRecord): string {
  const direct = record.fields.Brands.trim()
  const categoryBrand = categoryPaths(record.fields.Categories ?? '').find((path) => path[0].toLowerCase() === 'brands')?.at(-1)
  const firstWord = record.fields.Name.split(/[\s-]+/)[0]
  const inferred = KNOWN_BRANDS.find((candidate) => normalized(candidate) === normalized(firstWord))
  const source = direct || categoryBrand || inferred || 'Unbranded'
  return BRAND_OVERRIDES[source.toLowerCase()] ?? source
}

function petTypes(record: WooSourceRecord): ResolvedProduct['petTypes'] {
  const source = `${record.fields.Categories} ${record.fields.Name}`.toLowerCase()
  return (['Cat', 'Dog', 'Bird', 'Rabbit', 'Fish'] as const).filter((pet) => new RegExp(`\\b${pet.toLowerCase()}\\b`).test(source))
}

function attributes(record: WooSourceRecord): Record<string, string[]> | undefined {
  const result: Record<string, string[]> = {}
  for (let index = 1; index <= 4; index += 1) {
    const name = record.fields[`Attribute ${index} name`]?.trim()
    const values = record.fields[`Attribute ${index} value(s)`]?.split(',').map((value) => value.trim()).filter(Boolean)
    if (name && values?.length) result[name] = unique(values)
  }
  return Object.keys(result).length ? result : undefined
}

function variantOptions(record: WooSourceRecord): Record<string, string> {
  const result: Record<string, string> = {}
  for (let index = 1; index <= 4; index += 1) {
    const name = record.fields[`Attribute ${index} name`]?.trim()
    const value = record.fields[`Attribute ${index} value(s)`]?.trim()
    if (name && value) result[name] = value
  }
  return result
}

function urlMap(): Map<string, { slug: string; url: string }> {
  const rows = parse(readFileSync(URL_CSV, 'utf8'), { bom: true, columns: true, skip_empty_lines: true }) as Record<string, string>[]
  return new Map(rows.filter((row) => row['Post ID']).map((row) => [row['Post ID'], { slug: row.Slug, url: row.URL }]))
}

function mediaFilename(relativePath: string): string {
  const hash = createHash('sha1').update(relativePath).digest('hex').slice(0, 10)
  return `wp-${hash}-${basename(relativePath).replace(/[^a-zA-Z0-9._-]+/g, '-')}`.slice(-240)
}

function lexicalText(value: string) {
  if (!value) return undefined
  const children = value.split(/\n{2,}/).filter(Boolean).map((text) => ({
    type: 'paragraph', format: '', indent: 0, version: 1, direction: null,
    textFormat: 0, textStyle: '',
    children: [{ type: 'text', format: 0, style: '', mode: 'normal', detail: 0, version: 1, text }],
  }))
  return { root: { type: 'root', format: '', indent: 0, version: 1, direction: null, children } }
}

async function resolveProducts(): Promise<{ products: ResolvedProduct[]; errors: string[]; warnings: string[] }> {
  const woo = parseWooCommerceCSV(readFileSync(WOO_CSV, 'utf8'))
  const groups = groupWooProducts(woo.records)
  const workbook = workbookIndex(await workbookRows())
  const urls = urlMap()
  const errors: string[] = []
  const warnings = [
    `${woo.recoveredRecordCount} malformed source records recovered; ${woo.ignoredFragmentCount} non-product fragments ignored`,
  ]
  const products: ResolvedProduct[] = []

  for (const group of groups) {
    const record = group.product
    const wooSKU = record.fields.SKU.trim()
    const matchedWorkbook = workbookMatch(record.fields.Name, wooSKU, workbook)
    const productSKU = wooSKU || matchedWorkbook?.sku || `WC-P-${record.id}`
    const productPrice = resolvePrice(record, matchedWorkbook)
    const context = record.fields.Categories
    let productWeight = resolveWeight(record, context, matchedWorkbook)
    const parentImages = productImagePaths(record)
    if (record.id === '9902' && !parentImages.length) {
      parentImages.push('2024/12/woocommerce-placeholder.png')
      warnings.push('#9902 Eco+ Carbon Clean Cat Litter had no source image; assigned the archived WooCommerce placeholder')
    }

    const resolvedVariants: Array<ResolvedVariant | undefined> = group.variants.map((variant) => {
      const variantWorkbook = workbookMatch(variant.fields.Name, variant.fields.SKU.trim(), workbook) ?? matchedWorkbook
      const price = resolvePrice(variant, variantWorkbook)
      const effectivePrice = price.price ?? productPrice.price
      let weight = resolveWeight(variant, `${record.fields.Name} ${context} ${Object.values(variantOptions(variant)).join(' ')}`, variantWorkbook)
      if (weight.grams == null && productWeight.grams != null) weight = { ...productWeight, source: `parent_${productWeight.source}` }
      if (effectivePrice == null) errors.push(`#${variant.id} ${variant.fields.Name}: no WooCommerce or workbook price`)
      if (weight.grams == null) errors.push(`#${variant.id} ${variant.fields.Name}: no defensible shipping weight`)
      if (effectivePrice == null || weight.grams == null) return undefined
      const childImages = productImagePaths(variant)
      return {
        wooID: variant.id,
        name: variant.fields.Name.trim() || `${record.fields.Name} variant ${variant.id}`,
        options: variantOptions(variant),
        sku: variant.fields.SKU.trim() || `WC-V-${variant.id}`,
        price: effectivePrice,
        compareAtPrice: price.compareAtPrice ?? productPrice.compareAtPrice,
        stock: stock(variant),
        weightGrams: weight.grams,
        imagePath: (childImages.length ? childImages : parentImages)[0],
        priceSource: price.price == null ? `parent_${productPrice.source}` : price.source,
        weightSource: weight.source,
      }
    })
    const variants = resolvedVariants.filter((variant): variant is ResolvedVariant => variant != null)

    let effectivePrice = productPrice.price
    let effectiveCompareAtPrice = productPrice.compareAtPrice
    if (group.effectiveType === 'variable' && variants.length) {
      const cheapest = [...variants].sort((left, right) => left.price - right.price)[0]
      effectivePrice = cheapest.price
      effectiveCompareAtPrice = cheapest.compareAtPrice
      const lightest = [...variants].sort((left, right) => left.weightGrams - right.weightGrams)[0]
      productWeight = { grams: lightest.weightGrams, source: `lightest_variant_${lightest.weightSource}` }
    }
    if (effectivePrice == null) errors.push(`#${record.id} ${record.fields.Name}: no WooCommerce or workbook price`)
    if (productWeight.grams == null) errors.push(`#${record.id} ${record.fields.Name}: no defensible shipping weight`)

    const imagePaths = unique([...parentImages, ...group.variants.flatMap(productImagePaths)])
    if (!imagePaths.length) errors.push(`#${record.id} ${record.fields.Name}: no source image URL`)
    for (const imagePath of imagePaths) {
      if (!existsSync(join(MEDIA_ROOT, imagePath))) errors.push(`#${record.id} ${record.fields.Name}: missing local image ${imagePath}`)
      if (!MIME_TYPES[extname(imagePath).toLowerCase()]) errors.push(`#${record.id} ${record.fields.Name}: unsupported image ${imagePath}`)
    }
    if (effectivePrice == null || productWeight.grams == null || !imagePaths.length) continue

    const url = urls.get(record.id)
    const slug = url?.slug || slugify(record.fields.Name) || `product-${record.id}`
    products.push({
      wooID: record.id,
      name: record.fields.Name.trim(),
      slug,
      canonical: `/product/${slug}`,
      sku: productSKU,
      productType: group.effectiveType,
      description: plainTextFromHTML(record.fields.Description ?? ''),
      shortDescription: plainTextFromHTML(record.fields['Short description'] ?? ''),
      brand: brand(record),
      categories: categories(record),
      petTypes: petTypes(record),
      imagePaths,
      price: effectivePrice,
      compareAtPrice: effectiveCompareAtPrice,
      stock: group.effectiveType === 'variable' ? variants.reduce((sum, variant) => sum + variant.stock, 0) : stock(record),
      weightGrams: productWeight.grams,
      attributes: attributes(record),
      variants,
      featured: record.fields['Is featured?'].trim() === '1',
      status: record.fields.Published.trim() === '1' && record.fields['Visibility in catalog'].trim() !== 'hidden' ? 'active' : 'draft',
      priceSource: group.effectiveType === 'variable' ? 'cheapest_variant' : productPrice.source,
      weightSource: productWeight.source,
      fields: record.fields,
    })
  }

  const allSKUs = new Map<string, string>()
  const allSlugs = new Map<string, string>()
  for (const product of products) {
    const slug = product.slug.toLowerCase()
    if (allSlugs.has(slug)) {
      warnings.push(`Duplicate slug ${product.slug}; suffixed with WooCommerce ID ${product.wooID}`)
      product.slug = `${product.slug}-${product.wooID}`
    }
    allSlugs.set(product.slug.toLowerCase(), product.name)
    for (const item of [{ sku: product.sku, id: product.wooID, label: product.name }, ...product.variants.map((variant) => ({ sku: variant.sku, id: variant.wooID, label: variant.name }))]) {
      const key = item.sku.toLowerCase()
      if (allSKUs.has(key)) {
        warnings.push(`Duplicate SKU ${item.sku}; suffixed with WooCommerce ID ${item.id}`)
        item.sku = `${item.sku}-WP-${item.id}`
        if (item.id === product.wooID) product.sku = item.sku
        else product.variants.find((variant) => variant.wooID === item.id)!.sku = item.sku
      }
      allSKUs.set(item.sku.toLowerCase(), item.label)
    }
  }
  const slugs = new Set(products.map((product) => product.slug.toLowerCase()))
  for (const [sku, label] of allSKUs) {
    if (slugs.has(sku)) errors.push(`${label}: SKU ${sku} collides with a product slug`)
  }
  return { products, errors: unique(errors), warnings: unique(warnings) }
}

async function allDocs(payload: Awaited<ReturnType<typeof getPayload>>, collection: 'brands' | 'categories' | 'media' | 'products') {
  const docs: Record<string, unknown>[] = []
  for (let page = 1, hasNextPage = true; hasNextPage; page += 1) {
    const result = await payload.find({ collection, depth: 0, limit: 500, page, locale: 'all', overrideAccess: true })
    docs.push(...result.docs as unknown as Record<string, unknown>[])
    hasNextPage = Boolean(result.hasNextPage)
  }
  return docs
}

async function resolveTaxonomies(payload: Awaited<ReturnType<typeof getPayload>>, products: ResolvedProduct[]) {
  const result = { brands: new Map<string, number>(), categories: new Map<string, number>() }
  for (const collection of ['brands', 'categories'] as const) {
    const names = unique(collection === 'brands' ? products.map((product) => product.brand) : products.flatMap((product) => product.categories)).sort()
    const existing = await allDocs(payload, collection)
    const bySlug = new Map(existing.map((doc) => [String(doc.slug), Number(doc.id)]))
    for (const name of names) {
      const slug = slugify(name) || `${collection}-${createHash('sha1').update(name).digest('hex').slice(0, 8)}`
      let id = bySlug.get(slug)
      if (id == null) {
        const created = await payload.create({ collection, data: { name, slug } as never, locale: 'en' as never, overrideAccess: true })
        id = Number(created.id)
      }
      result[collection].set(name, id)
    }
  }
  return result
}

async function resolveMedia(payload: Awaited<ReturnType<typeof getPayload>>, products: ResolvedProduct[]) {
  const paths = unique(products.flatMap((product) => product.imagePaths)).sort()
  const altByPath = new Map<string, string>()
  products.forEach((product) => product.imagePaths.forEach((path) => {
    if (!altByPath.has(path)) altByPath.set(path, product.name)
  }))
  const existing = await allDocs(payload, 'media')
  const byFilename = new Map(existing.map((doc) => [String(doc.filename), Number(doc.id)]))
  const ids = new Map<string, number>()
  let uploaded = 0
  for (const [index, relativePath] of paths.entries()) {
    const filename = mediaFilename(relativePath)
    let id = byFilename.get(filename)
    if (id == null) {
      const absolutePath = join(MEDIA_ROOT, relativePath)
      const data = readFileSync(absolutePath)
      const created = await payload.create({
        collection: 'media',
        data: { alt: altByPath.get(relativePath) || basename(relativePath) } as never,
        file: { data, mimetype: MIME_TYPES[extname(relativePath).toLowerCase()], name: filename, size: data.length },
        locale: 'en' as never,
        overrideAccess: true,
      })
      id = Number(created.id)
      uploaded += 1
    }
    ids.set(relativePath, id)
    if ((index + 1) % 25 === 0 || index + 1 === paths.length) console.log(`Media ${index + 1}/${paths.length} (${uploaded} uploaded)`)
  }
  return ids
}

async function commitProducts(
  payload: Awaited<ReturnType<typeof getPayload>>,
  products: ResolvedProduct[],
  taxonomies: Awaited<ReturnType<typeof resolveTaxonomies>>,
  media: Map<string, number>,
) {
  const existing = await allDocs(payload, 'products')
  const bySKU = new Map(existing.filter((doc) => doc.sku).map((doc) => [String(doc.sku).toLowerCase(), doc]))
  const bySlug = new Map(existing.filter((doc) => doc.slug).map((doc) => [String(doc.slug).toLowerCase(), doc]))
  const req = await createLocalReq({}, payload)
  const startedTransaction = await initTransaction(req)
  let created = 0
  let updated = 0
  let archivedFixtures = 0
  const matchedExistingIDs = new Set<unknown>()
  try {
    for (const [index, product] of products.entries()) {
      const skuMatch = bySKU.get(product.sku.toLowerCase())
      const slugMatch = bySlug.get(product.slug.toLowerCase())
      if (skuMatch && slugMatch && skuMatch.id !== slugMatch.id) {
        throw new Error(`${product.name}: SKU and slug resolve to different existing products`)
      }
      const current = skuMatch ?? slugMatch
      if (current) matchedExistingIDs.add(current.id)
      const variantIDs = new Map(
        (Array.isArray(current?.variants) ? current.variants : [])
          .filter((variant): variant is Record<string, unknown> => Boolean(variant) && typeof variant === 'object')
          .filter((variant) => typeof variant.sku === 'string' && variant.id != null)
          .map((variant) => [String(variant.sku).toLowerCase(), variant.id]),
      )
      const data = {
        name: product.name,
        slug: product.slug,
        productType: product.productType,
        attributes: product.attributes,
        featured: product.featured,
        description: lexicalText(product.description),
        shortDescription: product.shortDescription,
        brand: taxonomies.brands.get(product.brand),
        categories: product.categories.map((category) => taxonomies.categories.get(category)),
        petTypes: product.petTypes,
        images: product.imagePaths.map((path) => media.get(path)),
        price: product.price,
        weightGrams: product.weightGrams,
        compareAtPrice: product.compareAtPrice,
        sku: product.sku,
        stock: product.stock,
        status: product.status,
        variants: product.variants.map((variant) => ({
          id: variantIDs.get(variant.sku.toLowerCase()),
          name: variant.name,
          options: variant.options,
          sku: variant.sku,
          price: variant.price,
          compareAtPrice: variant.compareAtPrice,
          weightGrams: variant.weightGrams,
          stock: variant.stock,
          image: variant.imagePath ? media.get(variant.imagePath) : undefined,
        })),
        details: { prescriptionRequired: false },
        seo: {
          title: product.fields['Meta: _yoast_wpseo_title'] || undefined,
          description: product.fields['Meta: _yoast_wpseo_metadesc'] || undefined,
          canonical: product.canonical,
        },
      }
      if (current) {
        await payload.update({ collection: 'products', id: current.id as number, data: data as never, locale: 'en' as never, overrideAccess: true, req })
        updated += 1
      } else {
        await payload.create({ collection: 'products', data: data as never, locale: 'en' as never, overrideAccess: true, req })
        created += 1
      }
      if ((index + 1) % 25 === 0 || index + 1 === products.length) console.log(`Products ${index + 1}/${products.length}`)
    }
    for (const fixture of existing.filter((doc) => String(doc.sku ?? '').startsWith('PZ-') && !matchedExistingIDs.has(doc.id))) {
      await payload.update({
        collection: 'products',
        id: fixture.id as number,
        data: { status: 'archived' },
        locale: 'en' as never,
        overrideAccess: true,
        req,
      })
      archivedFixtures += 1
    }
    if (startedTransaction) await commitTransaction(req as PayloadRequest & { payload: typeof payload })
    return { created, updated, archivedFixtures }
  } catch (error) {
    if (startedTransaction) await killTransaction(req as PayloadRequest & { payload: typeof payload })
    throw error
  }
}

async function main() {
  const commit = process.argv.includes('--commit')
  const reportPath = process.argv.find((argument) => argument.startsWith('--report='))?.slice('--report='.length) || DEFAULT_REPORT
  console.log(`WooCommerce import: ${commit ? 'COMMIT' : 'DRY RUN'}`)
  const result = await resolveProducts()
  const products = result.products
  const uniqueImages = unique(products.flatMap((product) => product.imagePaths))
  const report = {
    mode: commit ? 'commit' : 'dry-run',
    source: WOO_CSV,
    totals: {
      products: products.length,
      simple: products.filter((product) => product.productType === 'simple').length,
      variable: products.filter((product) => product.productType === 'variable').length,
      variants: products.reduce((sum, product) => sum + product.variants.length, 0),
      images: uniqueImages.length,
      brands: unique(products.map((product) => product.brand)).length,
      categories: unique(products.flatMap((product) => product.categories)).length,
    },
    errors: result.errors,
    warnings: result.warnings,
    priceSources: Object.fromEntries(Object.entries(Object.groupBy(products, (product) => product.priceSource)).map(([key, value]) => [key, value?.length ?? 0])),
    weightSources: Object.fromEntries(Object.entries(Object.groupBy(products, (product) => product.weightSource)).map(([key, value]) => [key, value?.length ?? 0])),
    assumedWeights: products.filter((product) => product.weightSource.startsWith('standard_')).map((product) => ({
      wooID: product.wooID, name: product.name, weightGrams: product.weightGrams, source: product.weightSource,
    })),
    products: products.map((product) => ({ ...product, fields: undefined })),
  }
  writeFileSync(reportPath, JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report.totals, null, 2))
  console.log(`Errors: ${result.errors.length}; warnings: ${result.warnings.length}`)
  console.log(`Audit: ${reportPath}`)
  if (result.errors.length) {
    result.errors.slice(0, 50).forEach((error) => console.error(`- ${error}`))
    throw new Error('Import blocked by unresolved source data')
  }
  if (!commit) return

  const payload = await getPayload({ config })
  const taxonomies = await resolveTaxonomies(payload, products)
  const media = await resolveMedia(payload, products)
  const counts = await commitProducts(payload, products, taxonomies, media)
  console.log(`Import complete: ${counts.created} created, ${counts.updated} updated, ${counts.archivedFixtures} stale fixtures archived`)
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
