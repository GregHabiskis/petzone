/**
 * PetZone Product Catalog Import Script v2
 *
 * Idempotent, duplicate-safe importer for 352 source entries.
 * Loads researched content from generated-content.json.
 * Detects duplicates by slug, SKU, and normalized name.
 * Supports batch processing with resume capability.
 * Validates all input data before creation.
 *
 * Usage:
 *   pnpm exec tsx scripts/import-petzone-catalog-v2.ts [--dry-run] [--entry_ids=1,2,3]
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { createHash } from 'node:crypto'
import { getPayload } from 'payload'
import config from '../src/payload.config'

// ─── Configuration ───────────────────────────────────────────────────────────

const MANIFEST_PATH = '/tmp/source-manifest.json'
const GROUPED_PATH = '/tmp/grouped-manifest.json'
const CONTENT_PATH = '/tmp/generated-content.json'
const IMAGE_DIR = '/home/jimmy/Projects/PetZone/product-images'
const PROGRESS_PATH = '/tmp/import-progress.json'
const LOG_PATH = '/tmp/import-log.json'

const MIME_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
}

// Brand normalization map (merge duplicates)
const BRAND_NORMALIZE: Record<string, string> = {
  'opti life versele-laga': 'Versele-Laga',
  'opti-life versele-laga': 'Versele-Laga',
  'oropharma versele-laga': 'Versele-Laga',
  'versele-laga': 'Versele-Laga',
  'lola & co': 'Lola & Co',
  'nature bridge classic': 'Nature Bridge',
  'nature bridge daily care': 'Nature Bridge',
  'truly grain free': 'Truly',
  'bellotta nutri plus': 'Bellotta',
  'purina felix': 'Purina Felix',
  'purina one': 'Purina ONE',
  "cat's up": "Cat's Up",
  "pet bee's": "Pet Bee's",
  'prama delicacy': 'Prama Delicacy',
  'smile cat': 'Smile Cat',
  'miow miow': 'Miow Miow',
  'helminticide-l': 'Helminticide-L',
}

// Category inference from product name
const CATEGORY_RULES: Array<{ pattern: RegExp; category: string }> = [
  { pattern: /shampoo|grooming|conditioner|anti.fungal/i, category: 'Grooming' },
  { pattern: /deworm|helminticide|medicated/i, category: 'Healthcare' },
  { pattern: /supplement|vitamin|probiotic|goat milk|electrolyte|multivitamin|paste|replacer/i, category: 'Supplements' },
  { pattern: /litter|deodo/i, category: 'Cat Litter' },
  { pattern: /treat|snack|creamy|jerky|freeze.dried|pudding/i, category: 'Treats' },
  { pattern: /pouch|canned|can |wet |pate/i, category: 'Wet Food' },
  { pattern: /dog food|dog dry|dog can/i, category: 'Dog Food' },
  { pattern: /cat food|cat dry|kitten/i, category: 'Cat Food' },
  { pattern: /bird|accessories|ear cleanser|pet care/i, category: 'Other' },
]

// ─── Types ───────────────────────────────────────────────────────────────────

interface SourceEntry {
  sourceEntryId: number
  originalProductName: string
  normalizedProductName: string
  excelProductName: string
  xlsxRow: number
  price: number
  csvPrice: number
  originalImageFilename: string
  imagePath: string
  imageExists: boolean
  imageMatchMethod: string
  brand: string
  productType: string
  size: string
  parentProductCandidate: string
  variantCandidate: boolean
  variantAttribute: string
  variantValue: string
  slug: string
  shortDescription: string
  fullDescription: string
  metaTitle: string
  metaDescription: string
  researchSources: string
  researchStatus: string
  validationStatus: string
  importStatus: string
  verificationStatus: string
  extractedWeight: string
  baseName: string
}

interface GeneratedContent {
  slug: string
  name: string
  description: string
  shortDescription: string
  metaTitle: string
  metaDescription: string
  features: string[]
  ingredients: string
  usage: string
}

interface ImportLogEntry {
  sourceEntryId: number
  name: string
  action: 'created' | 'updated' | 'skipped' | 'error' | 'content_applied'
  reason: string
  productId?: number
  timestamp: string
}

interface ImportProgress {
  lastCompletedEntryId: number
  completedEntryIds: number[]
  startedAt: string
  updatedAt: string
  stats: {
    created: number
    updated: number
    skipped: number
    errors: number
    contentApplied: number
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 180)
}

function normalizeForComparison(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizeBrand(brand: string): string {
  const key = brand.toLowerCase().trim()
  return BRAND_NORMALIZE[key] || brand.trim()
}

function inferCategory(name: string): string {
  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(name)) return rule.category
  }
  return 'Other'
}

function sanitizeFilename(filename: string): string {
  return filename
    .replace(/×/g, 'x')
    .replace(/&/g, 'and')
    .replace(/[()]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/(^-|-$)/g, '')
}

function inferPetTypes(name: string): Array<'Cat' | 'Dog' | 'Bird' | 'Rabbit' | 'Fish'> {
  const lower = name.toLowerCase()
  if (/dog|canine/i.test(lower)) return ['Dog']
  if (/bird|avian/i.test(lower)) return ['Bird']
  if (/rabbit/i.test(lower)) return ['Rabbit']
  if (/fish|aquatic/i.test(lower)) return ['Fish']
  return ['Cat']
}

function parseSizeToGrams(sizeStr: string): number {
  if (!sizeStr) return 1000
  const s = sizeStr.toLowerCase().trim()
  const m = s.match(/([\d.]+)\s*(kg|g|gm|gr|ml|l)/)
  if (m) {
    const val = parseFloat(m[1])
    const unit = m[2]
    if (unit === 'kg') return Math.round(val * 1000)
    if (['g', 'gm', 'gr', 'ml'].includes(unit)) return Math.round(val)
    if (unit === 'l') return Math.round(val * 1000)
  }
  return 1000
}

function makeLexicalParagraph(text: string) {
  return {
    children: [{ detail: 0, format: 0, mode: 'normal' as const, style: '', text, type: 'text' as const, version: 1 }],
    direction: 'ltr', format: '', indent: 0, type: 'paragraph' as const, version: 1,
  }
}

function makeLexicalHeading(text: string, tag: string = 'h3') {
  return {
    children: [{ detail: 0, format: 0, mode: 'normal' as const, style: '', text, type: 'text' as const, version: 1 }],
    direction: 'ltr', format: '', indent: 0, type: 'heading' as const, version: 1, tag,
  }
}

function makeLexicalList(items: string[]) {
  return {
    children: items.map(item => ({
      children: [{ detail: 0, format: 0, mode: 'normal' as const, style: '', text: item, type: 'text' as const, version: 1 }],
      direction: 'ltr', format: '', indent: 0, type: 'listitem' as const, version: 1,
    })),
    direction: 'ltr', format: '', indent: 1, listType: 'bullet' as const, start: 1, type: 'list' as const, version: 1,
  }
}

function makeLexicalRoot(blocks: unknown[]) {
  return { children: blocks, direction: 'ltr', format: '', indent: 0, type: 'root' as const, version: 1 }
}

// ─── Load Data ───────────────────────────────────────────────────────────────

function loadManifest(): SourceEntry[] {
  const raw = readFileSync(MANIFEST_PATH, 'utf-8')
  return JSON.parse(raw)
}

function loadGrouped() {
  const raw = readFileSync(GROUPED_PATH, 'utf-8')
  return JSON.parse(raw)
}

function loadGeneratedContent(): Map<string, GeneratedContent> {
  const raw = readFileSync(CONTENT_PATH, 'utf-8')
  const content: GeneratedContent[] = JSON.parse(raw)
  const bySlug = new Map<string, GeneratedContent>()
  for (const c of content) {
    bySlug.set(c.slug, c)
  }
  return bySlug
}

function loadProgress(): ImportProgress {
  if (existsSync(PROGRESS_PATH)) {
    return JSON.parse(readFileSync(PROGRESS_PATH, 'utf-8'))
  }
  return {
    lastCompletedEntryId: 0,
    completedEntryIds: [],
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    stats: { created: 0, updated: 0, skipped: 0, errors: 0, contentApplied: 0 },
  }
}

function saveProgress(progress: ImportProgress) {
  progress.updatedAt = new Date().toISOString()
  writeFileSync(PROGRESS_PATH, JSON.stringify(progress, null, 2))
}

function appendLog(entry: ImportLogEntry) {
  let logs: ImportLogEntry[] = []
  if (existsSync(LOG_PATH)) {
    logs = JSON.parse(readFileSync(LOG_PATH, 'utf-8'))
  }
  logs.push(entry)
  writeFileSync(LOG_PATH, JSON.stringify(logs, null, 2))
}

// ─── Input Validation ────────────────────────────────────────────────────────

function validateEntry(entry: SourceEntry): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  if (!entry.originalProductName?.trim()) errors.push('Missing product name')
  if (!entry.sku?.trim() && !entry.sourceEntryId) errors.push('Missing SKU and source ID')
  if (entry.price === 0) errors.push('Zero price (needs XLSX match)')
  if (entry.price < 0) errors.push('Negative price')
  if (!entry.originalImageFilename?.trim()) errors.push('Missing image filename')
  if (!entry.brand?.trim()) errors.push('Missing brand')
  return { valid: errors.length === 0, errors }
}

// ─── Duplicate Detection ─────────────────────────────────────────────────────

interface DuplicateCheck {
  isDuplicate: boolean
  existingProductId?: number
  matchType?: 'slug' | 'sku' | 'normalized_name' | 'none'
  existingProduct?: any
}

async function checkDuplicate(
  payload: Awaited<ReturnType<typeof getPayload>>,
  entry: SourceEntry,
  existingProductsBySlug: Map<string, any>,
  existingProductsBySku: Map<string, any>,
  existingProductsByNormalName: Map<string, any>,
): Promise<DuplicateCheck> {
  const slug = slugify(entry.originalProductName) || `product-${entry.sourceEntryId}`
  const sku = entry.sku || ''
  const normalName = normalizeForComparison(entry.originalProductName)

  // 1. Check by slug
  const bySlug = existingProductsBySlug.get(slug)
  if (bySlug) {
    return { isDuplicate: true, existingProductId: bySlug.id, matchType: 'slug', existingProduct: bySlug }
  }

  // 2. Check by SKU (if we have one)
  if (sku) {
    const bySku = existingProductsBySku.get(sku.toLowerCase())
    if (bySku) {
      return { isDuplicate: true, existingProductId: bySku.id, matchType: 'sku', existingProduct: bySku }
    }
  }

  // 3. Check by normalized name
  const byNormal = existingProductsByNormalName.get(normalName)
  if (byNormal) {
    return { isDuplicate: true, existingProductId: byNormal.id, matchType: 'normalized_name', existingProduct: byNormal }
  }

  return { isDuplicate: false, matchType: 'none' }
}

// ─── Content Application ─────────────────────────────────────────────────────

function applyGeneratedContent(
  entry: SourceEntry,
  generatedContent: Map<string, GeneratedContent>,
): { description: any; shortDescription: string; seoTitle: string; seoDescription: string; features: string[] } {
  const slug = slugify(entry.originalProductName)
  const content = generatedContent.get(slug)

  if (!content) {
    // Fallback: generate basic content
    const brand = normalizeBrand(entry.brand)
    const name = entry.originalProductName
    return {
      description: makeLexicalRoot([
        makeLexicalParagraph(`${name} is a premium pet product${brand ? ` from ${brand}` : ''} designed for your ${inferPetTypes(name).join(' & ').toLowerCase()}.`),
      ]),
      shortDescription: `Buy ${name}${brand ? ` by ${brand}` : ''}. Premium pet nutrition. Shop at PetZone Bangladesh.`.slice(0, 200),
      seoTitle: name.length > 50 ? `${name.slice(0, 47)}... - PetZone` : `${name} - PetZone`,
      seoDescription: `Buy ${name}${brand ? ` by ${brand}` : ''}. Best price in Bangladesh. Fast delivery. Shop at PetZone.`.slice(0, 160),
      features: [brand ? `Premium quality from ${brand}` : 'Premium quality'],
    }
  }

  // Build Lexical description from generated content
  const descBlocks: unknown[] = []

  // Main description paragraph
  if (content.description) {
    descBlocks.push(makeLexicalParagraph(content.description))
  }

  // Features
  if (content.features && content.features.length > 0) {
    descBlocks.push(makeLexicalHeading('Key Features'))
    descBlocks.push(makeLexicalList(content.features))
  }

  // Ingredients
  if (content.ingredients) {
    descBlocks.push(makeLexicalHeading('Ingredients'))
    descBlocks.push(makeLexicalParagraph(content.ingredients))
  }

  // Usage
  if (content.usage) {
    descBlocks.push(makeLexicalHeading('Usage'))
    descBlocks.push(makeLexicalParagraph(content.usage))
  }

  return {
    description: makeLexicalRoot(descBlocks),
    shortDescription: content.shortDescription || `Buy ${entry.originalProductName}. Premium pet nutrition. Shop at PetZone Bangladesh.`.slice(0, 200),
    seoTitle: content.metaTitle || (entry.originalProductName.length > 50 ? `${entry.originalProductName.slice(0, 47)}... - PetZone` : `${entry.originalProductName} - PetZone`),
    seoDescription: content.metaDescription || `Buy ${entry.originalProductName}. Best price in Bangladesh. Fast delivery. Shop at PetZone.`.slice(0, 160),
    features: content.features || [],
  }
}

// ─── Taxonomy Resolution ─────────────────────────────────────────────────────

async function resolveTaxonomies(
  payload: Awaited<ReturnType<typeof getPayload>>,
  entries: SourceEntry[],
) {
  const brands = new Map<string, number>()
  const categories = new Map<string, number>()

  const brandNames = [...new Set(entries.map(e => normalizeBrand(e.brand)).filter(Boolean))].sort()
  const existingBrands = await payload.find({ collection: 'brands', depth: 0, limit: 500, overrideAccess: true })
  const brandBySlug = new Map(existingBrands.docs.map((doc: any) => [doc.slug, doc.id]))

  for (const name of brandNames) {
    const slug = slugify(name) || `brand-${createHash('sha1').update(name).digest('hex').slice(0, 8)}`
    let id = brandBySlug.get(slug)
    if (id == null) {
      const created = await payload.create({ collection: 'brands', data: { name, slug } as never, overrideAccess: true })
      id = Number(created.id)
      console.log(`  Created brand: ${name} (${id})`)
    }
    brands.set(name, id)
  }

  const categoryNames = [...new Set(entries.map(e => inferCategory(e.originalProductName)))].sort()
  const existingCategories = await payload.find({ collection: 'categories', depth: 0, limit: 500, overrideAccess: true })
  const catBySlug = new Map(existingCategories.docs.map((doc: any) => [doc.slug, doc.id]))

  for (const name of categoryNames) {
    const slug = slugify(name) || `category-${createHash('sha1').update(name).digest('hex').slice(0, 8)}`
    let id = catBySlug.get(slug)
    if (id == null) {
      const created = await payload.create({ collection: 'categories', data: { name, slug } as never, overrideAccess: true })
      id = Number(created.id)
      console.log(`  Created category: ${name} (${id})`)
    }
    categories.set(name, id)
  }

  return { brands, categories }
}

// ─── Media Resolution ────────────────────────────────────────────────────────

async function resolveMedia(
  payload: Awaited<ReturnType<typeof getPayload>>,
  entries: SourceEntry[],
) {
  const imagePaths = [...new Set(entries.map(e => e.imagePath).filter(Boolean))].sort()
  const existingMedia = await payload.find({ collection: 'media', depth: 0, limit: 1000, overrideAccess: true })
  const mediaByFilename = new Map(existingMedia.docs.map((doc: any) => [doc.filename, doc.id]))

  const mediaMap = new Map<string, number>()
  let uploaded = 0
  let skipped = 0

  for (const [index, imagePath] of imagePaths.entries()) {
    const filename = basename(imagePath)
    let id = mediaByFilename.get(filename)
    if (id != null) {
      mediaMap.set(imagePath, id)
      skipped++
      continue
    }

    if (!existsSync(imagePath)) {
      console.warn(`  Missing image: ${imagePath}`)
      continue
    }

    const ext = extname(imagePath).toLowerCase()
    const mimetype = MIME_TYPES[ext]
    if (!mimetype) {
      console.warn(`  Unsupported image type: ${imagePath}`)
      continue
    }

    const data = readFileSync(imagePath)
    const alt = entries.find(e => e.imagePath === imagePath)?.originalProductName || filename

    try {
      const safeFilename = sanitizeFilename(filename)
      const created = await payload.create({
        collection: 'media',
        data: { alt } as never,
        file: { data, mimetype, name: safeFilename, size: data.length },
        overrideAccess: true,
      })
      id = Number(created.id)
      mediaMap.set(imagePath, id)
      uploaded++
      if (uploaded % 10 === 0) console.log(`  Uploaded ${uploaded}/${imagePaths.length} images...`)
    } catch (err) {
      console.error(`  Failed to upload ${filename}:`, err)
    }
  }

  console.log(`  Media: ${uploaded} uploaded, ${skipped} existing, ${imagePaths.length} total`)
  return mediaMap
}

// ─── Build Existing Product Index ────────────────────────────────────────────

async function buildExistingProductIndex(
  payload: Awaited<ReturnType<typeof getPayload>>,
) {
  const allProducts: any[] = []
  let page = 1, hasNext = true
  while (hasNext) {
    const result = await payload.find({
      collection: 'products', depth: 0, limit: 100, page, overrideAccess: true,
      select: { id: true, name: true, slug: true, sku: true, price: true, description: true, shortDescription: true, images: true, brand: true, categories: true },
    })
    allProducts.push(...result.docs)
    hasNext = result.hasNextPage
    page++
  }

  const bySlug = new Map<string, any>()
  const bySku = new Map<string, any>()
  const byNormalName = new Map<string, any>()

  for (const p of allProducts) {
    const doc = p as any
    if (doc.slug) bySlug.set(doc.slug, doc)
    if (doc.sku) bySku.set(doc.sku.toLowerCase(), doc)
    const normalName = normalizeForComparison(doc.name)
    if (normalName) byNormalName.set(normalName, doc)
  }

  console.log(`  Indexed ${allProducts.length} existing products (slug: ${bySlug.size}, sku: ${bySku.size}, name: ${byNormalName.size})`)
  return { bySlug, bySku, byNormalName, allProducts }
}

// ─── Product Creation/Update ─────────────────────────────────────────────────

async function upsertProduct(
  payload: Awaited<ReturnType<typeof getPayload>>,
  entry: SourceEntry,
  brandId: number,
  categoryIds: number[],
  mediaId: number | undefined,
  content: ReturnType<typeof applyGeneratedContent>,
  duplicate: DuplicateCheck,
  skuCounter: Map<string, number>,
  existingProductsBySku: Map<string, any>,
): Promise<ImportLogEntry> {
  const name = entry.originalProductName
  const brand = normalizeBrand(entry.brand)
  const size = entry.size || ''
  const price = entry.price || 0

  // Generate SKU with uniqueness check
  const b = brand.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6)
  const m = (size || name).toLowerCase().match(/([\d.]+)\s*(kg|g|gm|ml|l)/)
  const sizeCode = m ? m[0].replace(/\s/g, '').toUpperCase() : 'XX'
  const words = name.split(/\s+/).filter(w => w.length > 2).slice(0, 3)
  const code = words.map(w => w[0].toUpperCase()).join('')
  const skuBase = `${b}-${sizeCode}-${code}`
  
  // Find unique SKU
  let idx = (skuCounter.get(skuBase) || 0) + 1
  let sku = `${skuBase}-${String(idx).padStart(3, '0')}`
  while (existingProductsBySku.has(sku.toLowerCase())) {
    idx++
    sku = `${skuBase}-${String(idx).padStart(3, '0')}`
  }
  skuCounter.set(skuBase, idx)

  const slug = slugify(name) || `product-${entry.sourceEntryId}`
  const weightGrams = parseSizeToGrams(size)

  const productData: Record<string, unknown> = {
    name,
    slug,
    productType: 'simple',
    brand: brandId,
    categories: categoryIds,
    petTypes: inferPetTypes(name),
    images: mediaId ? [mediaId] : [],
    price,
    weightGrams,
    sku,
    stock: 10,
    status: 'draft',
    shortDescription: content.shortDescription,
    description: content.description,
    seo: { title: content.seoTitle, description: content.seoDescription },
    details: {
      origin: '',
      prescriptionRequired: false,
      safetyNote: 'Store in a cool, dry place. Keep out of reach of children.',
    },
  }

  try {
    if (duplicate.isDuplicate && duplicate.existingProductId) {
      // Update existing product
      await payload.update({
        collection: 'products',
        id: duplicate.existingProductId,
        data: productData,
        overrideAccess: true,
      })
      return {
        sourceEntryId: entry.sourceEntryId,
        name,
        action: 'updated',
        reason: `Duplicate detected (${duplicate.matchType}), updated existing product ID=${duplicate.existingProductId}`,
        productId: duplicate.existingProductId,
        timestamp: new Date().toISOString(),
      }
    } else {
      // Create new product
      const created = await payload.create({
        collection: 'products',
        data: productData as never,
        overrideAccess: true,
      })
      return {
        sourceEntryId: entry.sourceEntryId,
        name,
        action: 'created',
        reason: 'New product',
        productId: Number(created.id),
        timestamp: new Date().toISOString(),
      }
    }
  } catch (err: any) {
    return {
      sourceEntryId: entry.sourceEntryId,
      name,
      action: 'error',
      reason: err.message || String(err),
      timestamp: new Date().toISOString(),
    }
  }
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2)
  const dryRun = args.includes('--dry-run')
  const entryIdsArg = args.find(a => a.startsWith('--entry_ids='))
  const entryIdsFilter = entryIdsArg ? entryIdsArg.split('=')[1].split(',').map(Number) : null

  console.log('=== PetZone Catalog Import v2 ===')
  console.log(`Dry run: ${dryRun}`)
  if (entryIdsFilter) console.log(`Entry IDs filter: ${entryIdsFilter.join(', ')}`)
  console.log('')

  const payload = await getPayload({ config })

  // Load all data
  console.log('Loading data...')
  const entries = loadManifest()
  console.log(`  ${entries.length} source entries loaded`)

  const generatedContent = loadGeneratedContent()
  console.log(`  ${generatedContent.size} generated content entries loaded`)

  const progress = loadProgress()
  console.log(`  Progress: ${progress.completedEntryIds.length} entries already processed`)

  // Filter entries if specific IDs provided
  const entriesToProcess = entryIdsFilter
    ? entries.filter(e => entryIdsFilter.includes(e.sourceEntryId))
    : entries.filter(e => !progress.completedEntryIds.includes(e.sourceEntryId))

  console.log(`  ${entriesToProcess.length} entries to process in this run`)

  if (entriesToProcess.length === 0) {
    console.log('\nNo entries to process. All done!')
    process.exit(0)
  }

  // Validate entries
  console.log('\nValidating entries...')
  const validEntries: SourceEntry[] = []
  const invalidEntries: Array<{ entry: SourceEntry; errors: string[] }> = []
  for (const entry of entriesToProcess) {
    const { valid, errors } = validateEntry(entry)
    if (valid) {
      validEntries.push(entry)
    } else {
      invalidEntries.push({ entry, errors })
    }
  }
  console.log(`  Valid: ${validEntries.length}, Invalid: ${invalidEntries.length}`)
  if (invalidEntries.length > 0) {
    console.log('  Invalid entries:')
    for (const { entry, errors } of invalidEntries.slice(0, 10)) {
      console.log(`    ID=${entry.sourceEntryId}: ${entry.originalProductName} — ${errors.join(', ')}`)
    }
  }

  if (dryRun) {
    console.log('\n=== DRY RUN — No changes will be made ===')
    console.log(`Would process ${validEntries.length} valid entries`)
    process.exit(0)
  }

  // Resolve taxonomies
  console.log('\nResolving taxonomies...')
  const { brands, categories } = await resolveTaxonomies(payload, validEntries)
  console.log(`  ${brands.size} brands, ${categories.size} categories`)

  // Upload media
  console.log('\nUploading media...')
  const mediaMap = await resolveMedia(payload, validEntries)

  // Build existing product index
  console.log('\nBuilding existing product index...')
  const { bySlug, bySku, byNormalName } = await buildExistingProductIndex(payload)

  // Process entries
  console.log('\nProcessing entries...')
  const skuCounter = new Map<string, number>()
  const stats = { created: 0, updated: 0, skipped: 0, errors: 0, contentApplied: 0 }

  for (let i = 0; i < validEntries.length; i++) {
    const entry = validEntries[i]
    const progressPct = ((i + 1) / validEntries.length * 100).toFixed(1)
    process.stdout.write(`\r  [${progressPct}%] Processing ID=${entry.sourceEntryId}: ${entry.originalProductName.slice(0, 50)}...`)

    try {
      // Check for duplicates
      const duplicate = await checkDuplicate(payload, entry, bySlug, bySku, byNormalName)

      // Apply generated content
      const content = applyGeneratedContent(entry, generatedContent)
      stats.contentApplied++

      // Resolve brand and category
      const brandName = normalizeBrand(entry.brand)
      const brandId = brands.get(brandName)
      if (!brandId) {
        console.warn(`\n  No brand ID for: ${brandName}`)
        stats.errors++
        appendLog({
          sourceEntryId: entry.sourceEntryId,
          name: entry.originalProductName,
          action: 'error',
          reason: `No brand ID for: ${brandName}`,
          timestamp: new Date().toISOString(),
        })
        continue
      }

      const categoryName = inferCategory(entry.originalProductName)
      const categoryId = categories.get(categoryName)
      const categoryIds = categoryId ? [categoryId] : []

      const mediaId = mediaMap.get(entry.imagePath)

      // Upsert product
      const logEntry = await upsertProduct(
        payload, entry, brandId, categoryIds, mediaId, content, duplicate, skuCounter, bySku,
      )

      appendLog(logEntry)

      if (logEntry.action === 'created') stats.created++
      else if (logEntry.action === 'updated') stats.updated++
      else if (logEntry.action === 'error') stats.errors++

      // Update progress
      progress.completedEntryIds.push(entry.sourceEntryId)
      progress.lastCompletedEntryId = entry.sourceEntryId
      progress.stats = stats
      if (i % 10 === 0) saveProgress(progress)

    } catch (err: any) {
      console.error(`\n  Fatal error on ID=${entry.sourceEntryId}:`, err.message)
      stats.errors++
      appendLog({
        sourceEntryId: entry.sourceEntryId,
        name: entry.originalProductName,
        action: 'error',
        reason: err.message || String(err),
        timestamp: new Date().toISOString(),
      })
    }
  }

  // Final save
  saveProgress(progress)

  console.log(`\n\n=== Import Complete ===`)
  console.log(`  Created: ${stats.created}`)
  console.log(`  Updated: ${stats.updated}`)
  console.log(`  Errors: ${stats.errors}`)
  console.log(`  Content applied: ${stats.contentApplied}`)
  console.log(`  Total processed: ${validEntries.length}`)
  console.log(`  Invalid (skipped): ${invalidEntries.length}`)

  process.exit(0)
}

main().catch((err) => {
  console.error('Import failed:', err)
  process.exit(1)
})
