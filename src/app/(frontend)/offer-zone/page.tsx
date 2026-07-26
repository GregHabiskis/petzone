import { ProductCard } from '@/components/product-card'
import { getStorefrontProducts } from '@/lib/storefront-products'

export const dynamic = 'force-dynamic'

export default async function OfferPage() {
  const products = await getStorefrontProducts()
  const offers = products.filter((product) => product.compareAtPrice && product.compareAtPrice > product.price)

  return (
    <>
      <section className="page-hero">
        <div className="shell">
          <p className="eyebrow">OFFER ZONE</p>
          <h1>Useful savings, clearly explained.</h1>
          <p>Current Pet Zone offers with prices and availability shown upfront.</p>
        </div>
      </section>
      <section className="section shell">
        {offers.length > 0
          ? <div className="product-grid">{offers.map((product) => <ProductCard key={product.id} product={product} />)}</div>
          : <div className="empty-state"><h2>No offers available</h2><p>Check back soon for new savings.</p></div>}
      </section>
    </>
  )
}
