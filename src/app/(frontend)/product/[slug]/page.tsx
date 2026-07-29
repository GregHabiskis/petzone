import { notFound } from 'next/navigation'
import { CMSRichText } from '@/components/cms-rich-text'
import { ProductCard } from '@/components/product-card'
import { ProductGallery, type GalleryImage } from '@/components/product-gallery'
import { ProductPurchaseAction } from '@/components/product-purchase-action'
import { ProductReviews } from '@/components/product-reviews'
import { ProductViewTracker } from '@/components/product-view-tracker'
import { formatBDT } from '@/lib/commerce'
import { getCurrentUser } from '@/lib/current-user'
import { normalizeMediaURL } from '@/lib/media-url'
import { productPageMetadata } from '@/lib/product-seo'
import { getStorefrontProductBySlug, getStorefrontProductDocuments, getStorefrontProducts } from '@/lib/storefront-products'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const product = await getStorefrontProductBySlug(slug)
  return product ? productPageMetadata(product) : {}
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const [{ user }, product, products, documents] = await Promise.all([
    getCurrentUser(),
    getStorefrontProductBySlug(slug),
    getStorefrontProducts(),
    getStorefrontProductDocuments(slug),
  ])
  if (!product || !documents) notFound()
  const images = (Array.isArray(documents.images) ? documents.images : []).flatMap<GalleryImage>((image) => {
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
  const productPets = new Set((product.petTypes?.length ? product.petTypes : [product.category]).map((pet) => pet.toLocaleLowerCase()))
  const related = products
    .filter((candidate) => {
      if (candidate.id === product.id) return false
      if (candidate.brand === product.brand) return true
      const candidatePets = candidate.petTypes?.length ? candidate.petTypes : [candidate.category]
      return candidatePets.some((pet) => productPets.has(pet.toLocaleLowerCase()))
    })
    .slice(0, 4)

  return (
    <>
      <ProductViewTracker product={product} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', '@type': 'Product', name: product.name, image: images.map((image) => image.url), description: product.shortDescription || product.description, sku: product.sku, brand: { '@type': 'Brand', name: product.brand }, offers: { '@type': 'Offer', priceCurrency: 'BDT', price: product.price, availability: product.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', url: `${process.env.NEXT_PUBLIC_SITE_URL}/product/${product.slug}`, itemCondition: 'https://schema.org/NewCondition' } }).replaceAll('<', '\\u003c') }} />
      <section className="section shell">
        <div className="vet-feature product-detail-image">
          <ProductGallery images={images} productName={product.name} />
          <div className="vet-copy">
            <p className="eyebrow">{product.brand}</p>
            <h1>{product.name}</h1>
            <h2>{formatBDT(product.price)}</h2>
            <p>SKU: {product.sku}</p>
            <p className={product.inStock ? 'stock' : 'out'}>{product.inStock ? 'In stock · usually ships in 1–2 days' : 'Out of stock'}</p>
            {product.compareAtPrice ? <p className="compare-price"><del>{formatBDT(product.compareAtPrice)}</del></p> : null}
            {product.shortDescription ? <p>{product.shortDescription}</p> : null}
            <ProductPurchaseAction product={product} />
            <p><a href="https://wa.me/88001787101001">Need help choosing? Chat with Pet Zone.</a></p>
          </div>
        </div>
      </section>
      <section className="section shell content-copy"><h2>Product description</h2><CMSRichText data={documents.description} />{documents.details?.ingredients ? <><h2>Ingredients</h2><CMSRichText data={documents.details.ingredients} /></> : null}{documents.details?.usage ? <><h2>Usage</h2><CMSRichText data={documents.details.usage} /></> : null}{documents.details?.storage ? <><h2>Storage</h2><CMSRichText data={documents.details.storage} /></> : null}{documents.details?.origin ? <><h2>Origin</h2><p>{documents.details.origin}</p></> : null}{documents.details?.safetyNote ? <><h2>Safety information</h2><p>{documents.details.safetyNote}</p></> : null}</section>
      {related.length > 0 ? <section className="section shell"><div className="section-heading"><div><p className="eyebrow">YOU MAY ALSO LIKE</p><h2>Related products</h2></div></div><div className="product-grid">{related.map((item) => <ProductCard key={item.id} product={item} />)}</div></section> : null}
      <section className="section shell product-reviews"><ProductReviews productSlug={product.slug} isAuthenticated={Boolean(user)} /></section>
    </>
  )
}
