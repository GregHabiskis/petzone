import { getPayload } from 'payload'
import config from '../src/payload.config.ts'

async function main() {
  const payload = await getPayload({ config })
  
  const mediaCount = await payload.count({ collection: 'media', overrideAccess: true })
  console.log('Total media records:', mediaCount.totalDocs)
  
  const media = await payload.find({ collection: 'media', depth: 0, limit: 5, overrideAccess: true, select: { id: true, filename: true, createdAt: true } })
  console.log('\nSample media records:')
  for (const m of media.docs) {
    console.log('  ID=' + (m as any).id + ' | ' + (m as any).filename + ' | ' + (m as any).createdAt)
  }
  
  const lastMedia = await payload.find({ collection: 'media', depth: 0, limit: 5, overrideAccess: true, sort: '-id', select: { id: true, filename: true, createdAt: true } })
  console.log('\nLast media records:')
  for (const m of lastMedia.docs) {
    console.log('  ID=' + (m as any).id + ' | ' + (m as any).filename + ' | ' + (m as any).createdAt)
  }
  
  const allMedia = await payload.find({ collection: 'media', depth: 0, limit: 1000, overrideAccess: true, select: { id: true, createdAt: true } })
  const byDate: Record<string, number> = {}
  for (const m of allMedia.docs) {
    const d = (m as any).createdAt.slice(0, 10)
    byDate[d] = (byDate[d] || 0) + 1
  }
  console.log('\nMedia by creation date:')
  for (const [d, c] of Object.entries(byDate).sort()) {
    console.log('  ' + d + ': ' + c)
  }
  
  // Check brand collection
  const brands = await payload.find({ collection: 'brands', depth: 0, limit: 100, overrideAccess: true, select: { id: true, name: true, slug: true } })
  console.log('\nTotal brands:', brands.totalDocs)
  const catCount = await payload.count({ collection: 'categories', overrideAccess: true })
  console.log('Total categories:', catCount.totalDocs)
  
  process.exit(0)
}
main()
