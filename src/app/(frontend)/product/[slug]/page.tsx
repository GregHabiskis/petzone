import Image from 'next/image'
import { notFound } from 'next/navigation'
import { ProductCard } from '@/components/product-card'
import { ProductPurchaseAction } from '@/components/product-purchase-action'
import { ProductReviews } from '@/components/product-reviews'
import { formatBDT } from '@/lib/commerce'
import { getCurrentUser } from '@/lib/current-user'
import { productPageMetadata } from '@/lib/product-seo'
import { getStorefrontProductBySlug, getStorefrontProducts } from '@/lib/storefront-products'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const product = await getStorefrontProductBySlug(slug)
  return product ? productPageMetadata(product) : {}
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const [{ user }, product, products] = await Promise.all([
    getCurrentUser(),
    getStorefrontProductBySlug(slug),
    getStorefrontProducts(),
  ])
  if (!product) notFound()
  const related = products
    .filter((candidate) => candidate.id !== product.id && (candidate.category === product.category || candidate.brand === product.brand))
    .slice(0, 4)

  return (
    <>
      <section className="section shell">
        <div className="vet-feature product-detail-image">
          <div className="vet-image"><Image src={product.image} alt={product.name.en} fill sizes="(max-width:767px) 100vw,50vw" style={{ objectFit: 'contain' }} /></div>
          <div className="vet-copy">
            <p className="eyebrow">{product.brand}</p>
            <h1>{product.name.en}</h1>
            <p lang="bn">{product.name.bn}</p>
            <h2>{formatBDT(product.price)}</h2>
            <p className={product.inStock ? 'stock' : 'out'}>{product.inStock ? 'In stock · usually ships in 1–2 days' : 'Out of stock'}</p>
            {product.compareAtPrice ? <p className="compare-price"><del>{formatBDT(product.compareAtPrice)}</del></p> : null}
            {product.shortDescription ? <p>{product.shortDescription.en}</p> : null}
            {product.shortDescription?.bn ? <p lang="bn">{product.shortDescription.bn}</p> : null}
            <ProductPurchaseAction product={product} />
            <p><a href="https://wa.me/88001787101001">Need help choosing? Chat with Pet Zone.</a></p>
          </div>
        </div>
      </section>
      {product.description ? <section className="section shell content-copy"><h2>Product description</h2><p>{product.description.en}</p><p lang="bn">{product.description.bn}</p></section> : null}
      {related.length > 0 ? <section className="section shell"><div className="section-heading"><div><p className="eyebrow">YOU MAY ALSO LIKE</p><h2>Related products</h2></div></div><div className="product-grid">{related.map((item) => <ProductCard key={item.id} product={item} />)}</div></section> : null}
      <section className="section shell product-reviews"><ProductReviews productSlug={product.slug} isAuthenticated={Boolean(user)} /></section>
    </>
  )
}
