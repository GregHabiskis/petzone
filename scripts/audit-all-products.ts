import { getPayload } from 'payload'
import config from '../src/payload.config.ts'
import * as fs from 'fs'

function extractText(richText: any): string {
  if (!richText) return ''
  try {
    const children = richText.children || []
    return children.map((c: any) => (c.children || []).map((t: any) => t.text || '').join('')).join(' ').slice(0, 500)
  } catch { return '' }
}

async function main() {
  const payload = await getPayload({ config })

  const count = await payload.count({ collection: 'products', overrideAccess: true })
  console.log('=== TOTAL PRODUCTS:', count.totalDocs, '===')

  const allProducts: any[] = []
  let page = 1
  let hasNext = true
  while (hasNext) {
    const result = await payload.find({
      collection: 'products',
      depth: 2,
      limit: 100,
      page,
      overrideAccess: true,
      select: {
        name: true, slug: true, sku: true, price: true, description: true,
        shortDescription: true, status: true, productType: true, images: true,
        brand: true, categories: true, petTypes: true, weightGrams: true,
        stock: true, createdAt: true, updatedAt: true, seo: true,
        variants: true, attributes: true, compareAtPrice: true
      }
    })
    allProducts.push(...result.docs)
    hasNext = result.hasNextPage
    page++
  }

  console.log('Fetched products:', allProducts.length)

  const simplified = allProducts.map(p => {
    const descText = extractText((p as any).description)
    const shortDesc = (p as any).shortDescription || ''
    const seoTitle = (p as any).seo?.title || ''
    const seoDesc = (p as any).seo?.description || ''
    const images = (p as any).images || []
    const firstImgId = images[0]?.image?.id || images[0]?.image || null

    return {
      id: (p as any).id,
      name: (p as any).name,
      slug: (p as any).slug,
      sku: (p as any).sku,
      price: (p as any).price,
      compareAtPrice: (p as any).compareAtPrice,
      weightGrams: (p as any).weightGrams,
      stock: (p as any).stock,
      status: (p as any).status,
      productType: (p as any).productType,
      brandId: (p as any).brand?.id || (p as any).brand || null,
      brandName: (p as any).brand?.name || null,
      categoryIds: ((p as any).categories || []).map((c: any) => c?.id || c),
      petTypes: (p as any).petTypes || [],
      imageCount: images.length,
      firstImageId: firstImgId,
      hasVariants: ((p as any).variants?.options?.length || 0) > 0,
      variantCount: (p as any).variants?.options?.length || 0,
      attributes: (p as any).attributes || [],
      descriptionText: descText,
      descriptionLength: descText.length,
      shortDescriptionText: shortDesc,
      seoTitle,
      seoDescription: seoDesc,
      createdAt: (p as any).createdAt,
      updatedAt: (p as any).updatedAt,
    }
  })

  fs.writeFileSync('/tmp/full-product-audit.json', JSON.stringify(simplified, null, 2))
  console.log('Written to /tmp/full-product-audit.json')

  let withImages = 0, withDesc = 0, withShortDesc = 0, withSeoTitle = 0, withVariants = 0, zeroPrice = 0
  for (const p of simplified) {
    if (p.imageCount > 0) withImages++
    if (p.descriptionLength > 0) withDesc++
    if (p.shortDescriptionText.length > 0) withShortDesc++
    if (p.seoTitle.length > 0) withSeoTitle++
    if (p.hasVariants) withVariants++
    if (p.price === 0) zeroPrice++
  }
  console.log('\n=== QUICK STATS ===')
  console.log('With images:', withImages)
  console.log('With description:', withDesc)
  console.log('With short description:', withShortDesc)
  console.log('With SEO title:', withSeoTitle)
  console.log('With variants:', withVariants)
  console.log('Zero price:', zeroPrice)
}

main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1) })
