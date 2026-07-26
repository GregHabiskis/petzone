/**
 * preservation-baseline.ts — READ-ONLY preservation invariant verifier
 *
 * Uses the Payload Local API to snapshot every collection's record count, IDs,
 * slugs, and key relationships. Outputs a JSON report that can be compared
 * before and after any migration phase.
 *
 * This script NEVER:
 *   Creates, updates, or deletes records
 *   Changes publication status
 *   Uploads files
 *   Modifies relationships
 *
 * Usage:
 *   pnpm dlx tsx --env-file=.env.local scripts/preservation-baseline.ts [--output baseline-YYYY-MM-DD.json]
 */

import { getPayload } from 'payload'
import config from '@payload-config'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

type BaselineReport = Record<string, unknown>

async function baseline(): Promise<BaselineReport> {
  const payload = await getPayload({ config })
  const report: BaselineReport = {}

  const collections = ['media', 'brands', 'categories', 'products', 'pages', 'posts'] as const

  for (const slug of collections) {
    const result = await payload.find({
      collection: slug,
      limit: 500,
      pagination: false,
      overrideAccess: true,
      depth: 1,
    })

    type Doc = Record<string, unknown>
    const docs = (result.docs as unknown as Doc[]).map((doc) => {
      const entry: Doc = {
        id: doc.id,
      }

      if (doc.slug) entry.slug = doc.slug
      if (doc.filename) entry.filename = doc.filename
      if (doc._status) entry._status = doc._status
      if (doc.status) entry.status = doc.status
      if (doc.createdAt) entry.createdAt = doc.createdAt
      if (doc.updatedAt) entry.updatedAt = doc.updatedAt

      if (slug === 'products') {
        entry.sku = doc.sku
        entry.price = doc.price
        entry.stock = doc.stock

        if (doc.brand) entry.brandId = typeof doc.brand === 'object' ? (doc.brand as { id?: unknown }).id : doc.brand
        if (doc.categories) {
          entry.categoryIds = (doc.categories as Array<unknown>).map((c: unknown) =>
            typeof c === 'object' ? (c as { id?: unknown }).id : c,
          )
        }
        if (doc.images) {
          entry.imageIds = (doc.images as Array<unknown>).map((img: unknown) =>
            typeof img === 'object' ? (img as { id?: unknown }).id : img,
          )
        }
      }

      if (slug === 'media' && doc.url) entry.url = doc.url
      if (slug === 'media' && doc.mimeType) entry.mimeType = doc.mimeType

      if (doc._status) entry.isPublished = doc._status === 'published'

      return entry
    })

    report[slug] = {
      totalDocs: result.totalDocs,
      docs,
      draftCount: docs.filter((d: Record<string, unknown>) => d._status === 'draft' || d.status === 'draft').length,
      publishedCount: docs.filter((d: Record<string, unknown>) => d._status === 'published' || d.status === 'active').length,
    }
  }

  return report
}

const outputArg = process.argv.find((a) => a.startsWith('--output='))
const outputPath = outputArg
  ? resolve(process.cwd(), outputArg.replace('--output=', ''))
  : resolve(process.cwd(), `baseline-${new Date().toISOString().split('T')[0]}.json`)

baseline()
  .then((report) => {
    writeFileSync(outputPath, JSON.stringify(report, null, 2), 'utf-8')
    console.log(`Baseline written to ${outputPath}`)
    console.log(`Collections: ${Object.keys(report).join(', ')}`)
    for (const [slug, data] of Object.entries(report)) {
      const d = data as { totalDocs: number; draftCount: number; publishedCount: number }
      console.log(`  ${slug}: ${d.totalDocs} total (${d.publishedCount} published, ${d.draftCount} draft)`)
    }
    process.exit(0)
  })
  .catch((error) => {
    console.error('Baseline failed:', error instanceof Error ? error.message : String(error))
    process.exit(1)
  })
