import { writeFileSync } from 'node:fs'
import { getPayload } from 'payload'
import config from '../src/payload.config'
import {
  getPayloadLexicalEditorConfig,
  lexicalNodeTypes,
  lexicalTextContent,
  normalizeProductDescription,
  normalizeProductPlainText,
  type ProductLexicalState,
} from '../src/lib/product-description'

const BATCH_SIZE = 100
const SAMPLE_LIMIT = 5

type ProductRecord = {
  id: number
  name: string
  sku?: string | null
  description?: unknown
  shortDescription?: string | null
}

type MigrationSummary = {
  mode: 'dry-run' | 'commit'
  scanned: number
  needingConversion: number
  alreadyValid: number
  skipped: number
  failed: number
  updated: number
  shortDescriptionsNeedingConversion: number
  shortDescriptionsUpdated: number
  examples: Array<{
    id: number
    sku?: string | null
    name: string
    before: string
    after: string
    beforeNodeTypes: string[]
    afterNodeTypes: string[]
  }>
  failures: Array<{ id: number; name: string; message: string }>
}

function sameJSON(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

function preview(value: unknown): string {
  const text = typeof value === 'string' ? value : lexicalTextContent(value)
  return text.replace(/\r?\n/g, '\\n').replace(/\s+/g, ' ').trim().slice(0, 360)
}

function parseReportPath(): string | undefined {
  return process.argv.find((argument) => argument.startsWith('--report='))?.slice('--report='.length)
}

const commit = process.argv.includes('--commit')
const reportPath = parseReportPath()
const summary: MigrationSummary = {
  mode: commit ? 'commit' : 'dry-run',
  scanned: 0,
  needingConversion: 0,
  alreadyValid: 0,
  skipped: 0,
  failed: 0,
  updated: 0,
  shortDescriptionsNeedingConversion: 0,
  shortDescriptionsUpdated: 0,
  examples: [],
  failures: [],
}

const payload = await getPayload({ config })
const editorConfig = getPayloadLexicalEditorConfig(payload)
let lastID = 0

try {
  while (true) {
    const result = await payload.find({
      collection: 'products',
      where: { id: { greater_than: lastID } },
      sort: 'id',
      depth: 0,
      limit: BATCH_SIZE,
      overrideAccess: true,
      select: { id: true, name: true, sku: true, description: true, shortDescription: true },
    })
    const products = result.docs as unknown as ProductRecord[]
    if (!products.length) break

    for (const product of products) {
      summary.scanned += 1
      lastID = product.id
      try {
        const normalized = normalizeProductDescription(product.description, { editorConfig }) as ProductLexicalState | null
        const descriptionChanged = normalized != null && !sameJSON(product.description, normalized)
        const normalizedShortDescription = product.shortDescription == null
          ? null
          : normalizeProductPlainText(product.shortDescription)
        const shortDescriptionChanged = product.shortDescription != null && normalizedShortDescription !== product.shortDescription

        if (!descriptionChanged && !shortDescriptionChanged) {
          if (product.description == null || (typeof product.description === 'string' && !product.description.trim())) summary.skipped += 1
          else summary.alreadyValid += 1
          continue
        }

        if (descriptionChanged) {
          summary.needingConversion += 1
        }
        if (shortDescriptionChanged) summary.shortDescriptionsNeedingConversion += 1
        if (summary.examples.length < SAMPLE_LIMIT && descriptionChanged) {
          summary.examples.push({
            id: product.id,
            sku: product.sku,
            name: product.name,
            before: preview(product.description),
            after: preview(normalized),
            beforeNodeTypes: lexicalNodeTypes(product.description),
            afterNodeTypes: lexicalNodeTypes(normalized),
          })
        }

        if (commit) {
          const data: Record<string, unknown> = {}
          if (descriptionChanged) data.description = normalized
          if (shortDescriptionChanged) data.shortDescription = normalizedShortDescription
          await payload.update({
            collection: 'products',
            id: product.id,
            data: data as never,
            overrideAccess: true,
          })
          summary.updated += 1
          if (shortDescriptionChanged) summary.shortDescriptionsUpdated += 1
        }
      } catch (error) {
        summary.failed += 1
        const message = error instanceof Error ? error.message : 'Unknown conversion error'
        summary.failures.push({ id: product.id, name: product.name, message })
        console.error(`Product ${product.id} (${product.name}) failed: ${message}`)
      }
    }

    console.log(`Scanned ${summary.scanned} products; ${summary.needingConversion} need conversion; ${summary.updated} updated`)
    if (!result.hasNextPage) break
  }

  if (reportPath) writeFileSync(reportPath, JSON.stringify(summary, null, 2))
  console.log(JSON.stringify(summary, null, 2))
  if (reportPath) console.log(`Report: ${reportPath}`)
} finally {
  await payload.destroy()
}

process.exit(summary.failed ? 1 : 0)
