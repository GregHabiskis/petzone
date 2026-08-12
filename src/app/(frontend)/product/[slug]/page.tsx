import { notFound } from 'next/navigation'
import { CMSRichText } from '@/components/cms-rich-text'
import { ProductCard } from '@/components/product-card'
import { ProductDetailInteractive } from '@/components/product-detail-interactive'
import { ProductReviews } from '@/components/product-reviews'
import { ProductViewTracker } from '@/components/product-view-tracker'
import { getCurrentUser } from '@/lib/current-user'
import { normalizeMediaURL } from '@/lib/media-url'
import { productPageMetadata } from '@/lib/product-seo'
import { getStorefrontProductBySlug, getStorefrontProductDocuments, getStorefrontRelatedProducts, mapStorefrontProduct } from '@/lib/storefront-products'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const product = await getStorefrontProductBySlug(slug)
  return product ? productPageMetadata(product) : {}
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const [{ user }, documents] = await Promise.all([
    getCurrentUser(),
    getStorefrontProductDocuments(slug),
  ])
  if (!documents) notFound()
  const product = mapStorefrontProduct(documents)
  const brandID = typeof documents.brand === 'object' && documents.brand ? documents.brand.id : documents.brand
  const categoryIDs = (documents.categories as unknown[] | undefined ?? [])
    .map((category) => typeof category === 'object' && category ? (category as { id?: string | number }).id : category)
    .filter((category): category is string | number => category != null)
  const related = await getStorefrontRelatedProducts(
    product.slug,
    brandID,
    product.brand,
    product.petTypes ?? [product.category],
    categoryIDs,
  )
  const images = (Array.isArray(documents.images) ? documents.images : []).flatMap((image) => {
    if (typeof image !== 'object' || !image) return []
    const url = normalizeMediaURL(image.url) ?? normalizeMediaURL(image.sizes?.card?.url) ?? normalizeMediaURL(image.thumbnailURL)
    if (!url) return []
    const thumbnailURL = normalizeMediaURL(image.sizes?.thumbnail?.url) ?? normalizeMediaURL(image.thumbnailURL)
    return [{
      id: String(image.id),
      url,
      ...(thumbnailURL ? { thumbnailURL } : {}),
      alt: image.alt || product.name,
      ...(image.width ? { width: image.width } : {}),
      ...(image.height ? { height: image.height } : {}),
    }]
  })
  return (
    <>
      <ProductViewTracker product={product} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', '@type': 'Product', name: product.name, image: images.map((image) => image.url), description: product.shortDescription || product.description, sku: product.sku, brand: { '@type': 'Brand', name: product.brand }, offers: { '@type': 'Offer', priceCurrency: 'BDT', price: product.price, availability: product.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', url: `${process.env.NEXT_PUBLIC_SITE_URL}/product/${product.slug}`, itemCondition: 'https://schema.org/NewCondition' } }).replaceAll('<', '\\u003c') }} />
      <section className="section shell">
        <ProductDetailInteractive product={product} images={images} />
      </section>
       <section className="section shell content-copy product-description"><h2>Product description</h2><CMSRichText data={documents.description} />{documents.details?.ingredients ? <><h2>Ingredients</h2><CMSRichText data={documents.details.ingredients} /></> : null}{documents.details?.usage ? <><h2>Usage</h2><CMSRichText data={documents.details.usage} /></> : null}{documents.details?.storage ? <><h2>Storage</h2><CMSRichText data={documents.details.storage} /></> : null}{documents.details?.origin ? <><h2>Origin</h2><p>{documents.details.origin}</p></> : null}{documents.details?.safetyNote ? <><h2>Safety information</h2><p>{documents.details.safetyNote}</p></> : null}</section>
      {related.length > 0 ? <section className="section shell"><div className="section-heading"><div><p className="eyebrow">YOU MAY ALSO LIKE</p><h2>Related products</h2></div></div><div className="product-grid">{related.map((item) => <ProductCard key={item.id} product={item} />)}</div></section> : null}
      <section className="section shell product-reviews"><ProductReviews productSlug={product.slug} isAuthenticated={Boolean(user)} /></section>
    </>
  )
}
