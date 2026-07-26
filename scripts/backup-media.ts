/**
 * backup-media.ts — READ-ONLY Media backup script
 *
 * Downloads all Media files to a local backup directory by reading their
 * Payload URLs (which resolve through S3 storage). Outputs a manifest
 * with file sizes and checksums for verification.
 *
 * This script NEVER:
 *   Creates, updates, or deletes Payload records
 *   Modifies storage or S3 objects
 *   Uploads files
 *
 * Usage:
 *   mkdir -p backups/media
 *   pnpm dlx tsx --env-file=.env.local scripts/backup-media.ts
 */

import { getPayload } from 'payload'
import config from '@payload-config'
import { createWriteStream, writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { get as httpsGet } from 'node:https'
import { get as httpGet } from 'node:http'

const BACKUP_DIR = resolve(process.cwd(), 'backups/media')

function download(url: string, dest: string): Promise<{ bytes: number; sha256: string }> {
  return new Promise((resolvePromise, reject) => {
    const hash = createHash('sha256')
    const stream = createWriteStream(dest)
    let bytes = 0

    const getFn = url.startsWith('https') ? httpsGet : httpGet
    getFn(url, { headers: { 'user-agent': 'PetZone-Backup/1.0' } }, (response: import('node:http').IncomingMessage) => {
      if (response.statusCode && response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        download(response.headers.location, dest).then(resolvePromise).catch(reject)
        return
      }
      if (response.statusCode !== 200) {
        reject(new Error(`HTTP ${response.statusCode} for ${url}`))
        return
      }
      response.on('data', (chunk: Buffer) => {
        bytes += chunk.length
        hash.update(chunk)
      })
      response.pipe(stream)
      stream.on('finish', () => resolvePromise({ bytes, sha256: hash.digest('hex') }))
      stream.on('error', reject)
    }).on('error', reject)
  })
}

async function main() {
  const payload = await getPayload({ config })
  const result = await payload.find({
    collection: 'media',
    limit: 100,
    pagination: false,
    overrideAccess: true,
    depth: 0,
  })

  mkdirSync(BACKUP_DIR, { recursive: true })
  const manifest: Array<{ id: unknown; filename: unknown; bytes: number; sha256: string }> = []

  for (const doc of result.docs) {
    const media = doc as { id: unknown; filename?: string; url?: string; mimeType?: string }
    const url = media.url
    if (!url) {
      console.warn(`  SKIP  ID=${media.id}: no URL`)
      continue
    }
    const filename = media.filename || `media-${String(media.id)}`
    const dest = resolve(BACKUP_DIR, filename)
    console.log(`  DOWNLOAD  ID=${media.id}  ${filename}  from ${url}`)
    try {
      const { bytes, sha256 } = await download(url, dest)
      manifest.push({ id: media.id, filename, bytes, sha256 })
      console.log(`  OK    ${bytes} bytes  sha256=${sha256.slice(0, 16)}...`)
    } catch (error) {
      console.error(`  FAIL  ${filename}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  const manifestPath = resolve(BACKUP_DIR, 'manifest.json')
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8')
  console.log(`\nManifest written to ${manifestPath}`)
  console.log(`Downloaded ${manifest.length}/${result.docs.length} files`)
}

main().catch((error) => {
  console.error('Backup failed:', error instanceof Error ? error.message : String(error))
  process.exit(1)
})
