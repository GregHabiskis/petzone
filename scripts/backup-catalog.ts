import { getPayload } from 'payload'
import config from '../src/payload.config.ts'
import * as fs from 'fs'

const BACKUP_DIR = '/tmp/catalog-backup-20260910'
fs.mkdirSync(BACKUP_DIR, { recursive: true })

function extractText(richText: any): string {
  if (!richText) return ''
  try {
    const children = richText.children || []
    return children.map((c: any) => (c.children || []).map((t: any) => t.text || '').join('')).join(' ')
  } catch { return '' }
}

async function main() {
  const payload = await getPayload({ config })
  const timestamp = new Date().toISOString()
  console.log('Backup started at:', timestamp)

  // 1. Export ALL products with full details
  console.log('Exporting products...')
  const allProducts: any[] = []
  let page = 1, hasNext = true
  while (hasNext) {
    const result = await payload.find({
      collection: 'products', depth: 2, limit: 100, page, overrideAccess: true,
    })
    allProducts.push(...result.docs)
    hasNext = result.hasNextPage
    page++
  }
  console.log('  Products exported:', allProducts.length)
  fs.writeFileSync(`${BACKUP_DIR}/products-full.json`, JSON.stringify(allProducts, null, 2))

  // 2. Export brands
  console.log('Exporting brands...')
  const brands = await payload.find({ collection: 'brands', depth: 0, limit: 200, overrideAccess: true })
  console.log('  Brands exported:', brands.totalDocs)
  fs.writeFileSync(`${BACKUP_DIR}/brands.json`, JSON.stringify(brands.docs, null, 2))

  // 3. Export categories
  console.log('Exporting categories...')
  const categories = await payload.find({ collection: 'categories', depth: 0, limit: 200, overrideAccess: true })
  console.log('  Categories exported:', categories.totalDocs)
  fs.writeFileSync(`${BACKUP_DIR}/categories.json`, JSON.stringify(categories.docs, null, 2))

  // 4. Export media
  console.log('Exporting media...')
  const allMedia: any[] = []
  page = 1; hasNext = true
  while (hasNext) {
    const result = await payload.find({
      collection: 'media', depth: 0, limit: 100, page, overrideAccess: true,
      select: { id: true, filename: true, url: true, createdAt: true, updatedAt: true, mimeTypes: true, filesize: true, width: true, height: true }
    })
    allMedia.push(...result.docs)
    hasNext = result.hasNextPage
    page++
  }
  console.log('  Media exported:', allMedia.length)
  fs.writeFileSync(`${BACKUP_DIR}/media.json`, JSON.stringify(allMedia, null, 2))

  // 5. Create simplified product manifest for comparison
  const simplified = allProducts.map((p: any) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    sku: p.sku,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    weightGrams: p.weightGrams,
    stock: p.stock,
    status: p.status,
    productType: p.productType,
    brandId: p.brand?.id || p.brand || null,
    brandName: p.brand?.name || null,
    categoryIds: (p.categories || []).map((c: any) => c?.id || c),
    petTypes: p.petTypes || [],
    imageCount: (p.images || []).length,
    firstImageId: (p.images || [])[0]?.image?.id || (p.images || [])[0]?.image || null,
    hasVariants: ((p.variants?.options?.length || 0) > 0),
    variantCount: p.variants?.options?.length || 0,
    descriptionText: extractText(p.description),
    descriptionLength: extractText(p.description).length,
    shortDescriptionText: p.shortDescription || '',
    seoTitle: p.seo?.title || '',
    seoDescription: p.seo?.description || '',
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  }))
  fs.writeFileSync(`${BACKUP_DIR}/products-simplified.json`, JSON.stringify(simplified, null, 2))

  // 6. Write backup metadata
  const metadata = {
    timestamp,
    products: allProducts.length,
    brands: brands.totalDocs,
    categories: categories.totalDocs,
    media: allMedia.length,
    description: 'Pre-cleanup catalog backup. Full product data + simplified manifest.',
  }
  fs.writeFileSync(`${BACKUP_DIR}/backup-metadata.json`, JSON.stringify(metadata, null, 2))

  console.log('\nBackup complete at:', new Date().toISOString())
  console.log('Location:', BACKUP_DIR)
  console.log('Files:')
  const files = fs.readdirSync(BACKUP_DIR)
  for (const f of files) {
    const stat = fs.statSync(`${BACKUP_DIR}/${f}`)
    console.log(`  ${f}: ${(stat.size / 1024).toFixed(1)} KB`)
  }

  process.exit(0)
}
main()
