/**
 * PetZone Product Catalog Import Script
 *
 * Imports 352 products from the PetZone source manifest into Payload CMS.
 * Handles brand/category creation, media upload, and product creation.
 *
 * Usage: pnpm exec tsx scripts/import-petzone-catalog.ts
 */
import { existsSync, readFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { createHash } from 'node:crypto'
import { getPayload } from 'payload'
import config from '../src/payload.config'

// ─── Configuration ───────────────────────────────────────────────────────────

const MANIFEST_PATH = '/tmp/source-manifest.json'
const GROUPED_PATH = '/tmp/grouped-manifest.json'
const IMAGE_DIR = '/home/jimmy/Projects/PetZone/product-images'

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

interface GroupedProduct {
  name: string
  brand: string
  entries: SourceEntry[]
  variantCount: number
  weights: string[]
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 180)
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

function makeSKU(brand: string, name: string, size: string, idx: number): string {
  const b = brand.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6)
  const m = (size || name).toLowerCase().match(/([\d.]+)\s*(kg|g|gm|ml|l)/)
  const sizeCode = m ? m[0].replace(/\s/g, '').toUpperCase() : 'XX'
  const words = name.split(/\s+/).filter(w => w.length > 2).slice(0, 3)
  const code = words.map(w => w[0].toUpperCase()).join('')
  return `${b}-${sizeCode}-${code}-${String(idx).padStart(3, '0')}`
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

function loadGrouped(): GroupedProduct[] {
  const raw = readFileSync(GROUPED_PATH, 'utf-8')
  const data = JSON.parse(raw)
  return [...(data.parentProducts || []), ...(data.standaloneProducts || [])]
}

// ─── Taxonomy Resolution ─────────────────────────────────────────────────────

async function resolveTaxonomies(
  payload: Awaited<ReturnType<typeof getPayload>>,
  entries: SourceEntry[],
) {
  const brands = new Map<string, number>()
  const categories = new Map<string, number>()

  // Resolve brands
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

  // Resolve categories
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
  const existingMedia = await payload.find({ collection: 'media', depth: 0, limit: 500, overrideAccess: true })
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

// ─── Product Creation ────────────────────────────────────────────────────────

async function createSimpleProduct(
  payload: Awaited<ReturnType<typeof getPayload>>,
  entry: SourceEntry,
  brandId: number,
  categoryIds: number[],
  mediaId: number | undefined,
  skuCounter: Map<string, number>,
) {
  const name = entry.originalProductName
  const brand = normalizeBrand(entry.brand)
  const size = entry.size || ''
  const price = entry.price || 0

  // SKU
  const b = brand.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6)
  const m = (size || name).toLowerCase().match(/([\d.]+)\s*(kg|g|gm|ml|l)/)
  const sizeCode = m ? m[0].replace(/\s/g, '').toUpperCase() : 'XX'
  const words = name.split(/\s+/).filter(w => w.length > 2).slice(0, 3)
  const code = words.map(w => w[0].toUpperCase()).join('')
  const skuBase = `${b}-${sizeCode}-${code}`
  const idx = (skuCounter.get(skuBase) || 0) + 1
  skuCounter.set(skuBase, idx)
  const sku = `${skuBase}-${String(idx).padStart(3, '0')}`

  // Slug
  const slug = slugify(name) || `product-${entry.sourceEntryId}`

  // Weight
  const weightGrams = parseSizeToGrams(size)

  // Short description
  const shortDescription = `Buy ${name}${brand ? ` by ${brand}` : ''}${size ? ` (${size})` : ''}. Premium pet nutrition. Shop at PetZone Bangladesh.`.slice(0, 200)

  // SEO
  const seoTitle = name.length > 50 ? `${name.slice(0, 47)}... - PetZone` : `${name} - PetZone`
  const seoDescription = `Buy ${name}${brand ? ` by ${brand}` : ''}${size ? ` (${size})` : ''}. Best price in Bangladesh. Fast delivery. Shop at PetZone.`.slice(0, 160)

  // Description (Lexical)
  const features: string[] = []
  if (brand) features.push(`Premium quality from ${brand}`)
  features.push('Complete and balanced nutrition')
  features.push('High-quality ingredients')

  const descBlocks = [
    makeLexicalParagraph(`${name} is a premium pet product${brand ? ` from ${brand}` : ''} designed for your ${inferPetTypes(name).join(' & ').toLowerCase()}. Made with high-quality ingredients, this product provides complete and balanced nutrition.`),
    makeLexicalHeading('Key Features'),
    makeLexicalList(features),
  ]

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
    shortDescription,
    description: makeLexicalRoot(descBlocks),
    seo: { title: seoTitle, description: seoDescription },
    details: {
      origin: '',
      prescriptionRequired: false,
      safetyNote: 'Store in a cool, dry place. Keep out of reach of children.',
    },
  }

  // Check for existing product by slug
  const existing = await payload.find({
    collection: 'products',
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })

  if (existing.docs[0]) {
    await payload.update({ collection: 'products', id: existing.docs[0].id, data: productData, overrideAccess: true })
    return { action: 'updated', name }
  }

  await payload.create({ collection: 'products', data: productData as never, overrideAccess: true })
  return { action: 'created', name }
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  console.log('=== PetZone Catalog Import ===\n')

  const payload = await getPayload({ config })

  console.log('Loading manifest...')
  const entries = loadManifest()
  console.log(`  ${entries.length} source entries loaded`)

  console.log('\nResolving taxonomies...')
  const { brands, categories } = await resolveTaxonomies(payload, entries)
  console.log(`  ${brands.size} brands, ${categories.size} categories`)

  console.log('\nUploading media...')
  const mediaMap = await resolveMedia(payload, entries)

  console.log('\nCreating products...')
  const skuCounter = new Map<string, number>()
  const results = { created: 0, updated: 0, errors: 0 }

  for (const entry of entries) {
    try {
      const brandName = normalizeBrand(entry.brand)
      const brandId = brands.get(brandName)
      if (!brandId) {
        console.warn(`  No brand ID for: ${brandName}`)
        results.errors++
        continue
      }

      const categoryName = inferCategory(entry.originalProductName)
      const categoryId = categories.get(categoryName)
      const categoryIds = categoryId ? [categoryId] : []

      const mediaId = mediaMap.get(entry.imagePath)

      const result = await createSimpleProduct(
        payload, entry, brandId, categoryIds, mediaId, skuCounter,
      )

      if (result.action === 'created') results.created++
      else results.updated++
    } catch (err) {
      console.error(`  Error creating ${entry.originalProductName}:`, err)
      results.errors++
    }
  }

  console.log(`\n=== Import Complete ===`)
  console.log(`  Created: ${results.created}`)
  console.log(`  Updated: ${results.updated}`)
  console.log(`  Errors: ${results.errors}`)
  console.log(`  Total: ${entries.length}`)

  process.exit(0)
}

main().catch((err) => {
  console.error('Import failed:', err)
  process.exit(1)
})
