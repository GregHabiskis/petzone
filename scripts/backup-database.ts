/**
 * backup-database.ts — READ-ONLY database backup via Payload Local API
 *
 * Exports every Payload collection's data to a timestamped JSON file.
 * This is a structural backup for migration safety — not a pg_dump
 * replacement for point-in-time recovery.
 *
 * For full PostgreSQL point-in-time recovery, use pg_dump directly:
 *   pg_dump --dbname="$DATABASE_URI" --format=custom --file=backups/db/petzone-$(date +%Y-%m-%d).dump
 *
 * Usage:
 *   mkdir -p backups/db
 *   pnpm dlx tsx --env-file=.env.local scripts/backup-database.ts
 */

import { getPayload } from 'payload'
import config from '@payload-config'
import { writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const BACKUP_DIR = resolve(process.cwd(), 'backups/db')

async function main() {
  const payload = await getPayload({ config })
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const allCollections = [
    'users', 'customers', 'media', 'brands', 'categories',
    'products', 'pages', 'posts', 'coupons', 'orders',
    'appointments', 'reviews',
  ]

  const backup: Record<string, unknown> = {
    _timestamp: timestamp,
    _generator: 'backup-database.ts via Payload Local API',
    _collections: allCollections,
  }

  mkdirSync(BACKUP_DIR, { recursive: true })

  for (const slug of allCollections) {
    try {
      const result = await payload.find({
        collection: slug as never,
        limit: 1000,
        pagination: false,
        locale: 'all',
        overrideAccess: true,
        depth: 0,
      })
      backup[slug] = {
        totalDocs: result.totalDocs,
        docs: result.docs,
      }
      console.log(`  ${slug}: ${result.totalDocs} docs`)
    } catch (error) {
      console.warn(`  ${slug}: FAILED - ${error instanceof Error ? error.message : String(error)}`)
      backup[slug] = { totalDocs: 0, error: String(error) }
    }
  }

  const filePath = resolve(BACKUP_DIR, `backup-${timestamp}.json`)
  writeFileSync(filePath, JSON.stringify(backup, null, 2), 'utf-8')
  const stats = await import('node:fs').then((fs) => fs.promises.stat(filePath))
  console.log(`\nBackup written to ${filePath}`)
  console.log(`Size: ${(stats.size / 1024 / 1024).toFixed(2)} MB`)
  process.exit(0)
}

main().catch((error) => {
  console.error('Backup failed:', error instanceof Error ? error.message : String(error))
  process.exit(1)
})
