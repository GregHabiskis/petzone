import { readFileSync } from 'node:fs'

const manifest = JSON.parse(readFileSync('/tmp/source-manifest.json', 'utf8'))

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 180)
}

function normalizeBrand(brand: string): string {
  const BRAND_NORMALIZE: Record<string, string> = {
    'jungle': 'Jungle',
  }
  const key = brand.toLowerCase().trim()
  return BRAND_NORMALIZE[key] || brand.trim()
}

function makeSKU(brand: string, name: string, size: string, idx: number): string {
  const b = brand.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6)
  const m = (size || name).toLowerCase().match(/([\d.]+)\s*(kg|g|gm|ml|l)/)
  const sizeCode = m ? m[0].replace(/\s/g, '').toUpperCase() : 'XX'
  const words = name.split(/\s+/).filter(w => w.length > 2).slice(0, 3)
  const code = words.map(w => w[0].toUpperCase()).join('')
  return `${b}-${sizeCode}-${code}-${String(idx).padStart(3, '0')}`
}

// Check entries 202-204
for (const entry of manifest.filter((e: any) => [202, 203, 204].includes(e.sourceEntryId))) {
  const brand = normalizeBrand(entry.brand)
  const sku = makeSKU(brand, entry.originalProductName, entry.size || '', 1)
  console.log(`ID=${entry.sourceEntryId}: ${entry.originalProductName}`)
  console.log(`  Brand: ${brand}`)
  console.log(`  Generated SKU: ${sku}`)
  console.log(`  Slug: ${slugify(entry.originalProductName)}`)
}
