'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { CustomSelect } from '@/components/custom-select'
import { Pagination } from '@/components/pagination'
import { ProductCard } from '@/components/product-card'
import { CATALOG_PETS, filterProducts, formatBDT, normalizeCatalogFilters, type Product } from '@/lib/commerce'
import { safeSearchTerm, trackEcommerceEvent } from '@/lib/tracking'
import type { StorefrontCatalogPage } from '@/lib/storefront-products'

const PAGE_SIZE_OPTIONS = [10, 20, 40, 60]
const DEFAULT_PAGE_SIZE = 20

export function ShopCatalog({ products, brands, catalog }: { products: Product[]; brands: string[]; catalog?: StorefrontCatalogPage }) {
  const searchParams = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  const clientFilters = normalizeCatalogFilters(products, {
    query: searchParams.get('q'),
    brand: searchParams.get('brand'),
    pet: searchParams.get('pet'),
    minPrice: searchParams.get('minPrice'),
    maxPrice: searchParams.get('maxPrice'),
  })
  const filters = catalog?.filters ?? clientFilters
  const filterBrands = ['All', ...brands]
  const pets = ['All', ...CATALOG_PETS]
  const visible = catalog ? catalog.products : filterProducts(products, filters)
  const visibleCount = catalog?.totalDocs ?? visible.length
  const page = catalog?.currentPage ?? Math.max(1, Number(searchParams.get('page')) || 1)
  const limit = PAGE_SIZE_OPTIONS.includes(Number(searchParams.get('limit')))
    ? Number(searchParams.get('limit'))
    : catalog?.pageSize ?? DEFAULT_PAGE_SIZE
  const totalPages = catalog?.totalPages ?? Math.max(1, Math.ceil(visible.length / limit))
  const currentPage = catalog?.currentPage ?? Math.min(page, totalPages)
  const start = (currentPage - 1) * limit
  const paged = catalog ? visible : visible.slice(start, start + limit)
  const trackedSearch = useRef('')

  useEffect(() => {
    const searchTerm = safeSearchTerm(filters.query)
    if (!searchTerm || trackedSearch.current === searchTerm) return
    trackedSearch.current = searchTerm
    trackEcommerceEvent({ name: 'search', search_term: searchTerm, result_count: visibleCount })
  }, [filters.query, visibleCount])

  function updateFilter(name: string, value: string, defaultValue = '') {
    const next = new URLSearchParams(searchParams.toString())
    if (!value || value === defaultValue) next.delete(name)
    else next.set(name, value)
    next.delete('page')
    const query = next.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
  }

  function goToPage(pageNumber: number) {
    const next = new URLSearchParams(searchParams.toString())
    if (pageNumber <= 1) next.delete('page')
    else next.set('page', String(pageNumber))
    const query = next.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
  }

  function setLimit(pageSize: number) {
    const next = new URLSearchParams(searchParams.toString())
    next.delete('page')
    if (pageSize === DEFAULT_PAGE_SIZE) next.delete('limit')
    else next.set('limit', String(pageSize))
    const query = next.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
  }

  return (
    <section className="section shell">
        <div className="content-grid">
          <aside className="filters">
            <h3>Filter products</h3>
            <div className="field">
              <label htmlFor="brand-filter">Brand</label>
              <CustomSelect id="brand-filter" value={filters.brand} onChange={(value) => updateFilter('brand', value, 'All')} options={filterBrands} label="Brand" />
            </div>
            <div className="field">
              <label htmlFor="pet-filter">Pet</label>
              <CustomSelect id="pet-filter" value={filters.pet} onChange={(value) => updateFilter('pet', value, 'All')} options={pets} label="Pet" />
            </div>
            <fieldset className="price-filter">
              <legend>Price Range</legend>
              <div className="price-values">
                <output htmlFor="minimum-price">{formatBDT(filters.minPrice)}</output>
                <span>to</span>
                <output htmlFor="maximum-price">{formatBDT(filters.maxPrice)}</output>
              </div>
              <label htmlFor="minimum-price">Minimum price</label>
              <input id="minimum-price" type="range" min={filters.priceFloor} max={filters.priceCeiling} value={filters.minPrice} onChange={(event) => updateFilter('minPrice', String(Math.min(Number(event.target.value), filters.maxPrice)), String(filters.priceFloor))} />
              <label htmlFor="maximum-price">Maximum price</label>
              <input id="maximum-price" type="range" min={filters.priceFloor} max={filters.priceCeiling} value={filters.maxPrice} onChange={(event) => updateFilter('maxPrice', String(Math.max(Number(event.target.value), filters.minPrice)), String(filters.priceCeiling))} />
            </fieldset>
            <button className="clear-filters" type="button" onClick={() => router.replace(pathname, { scroll: false })}>Clear filters</button>
            <p aria-live="polite">{visibleCount} results</p>
          </aside>
          <div>
            {paged.length > 0 ? (
              <div className="product-grid">{paged.map((product) => <ProductCard key={product.id} product={product} />)}</div>
            ) : (
              <div className="empty-state"><h2>No Products Found</h2><p>Try a broader search or clear your filters.</p></div>
            )}
            <Pagination currentPage={currentPage} totalPages={totalPages} pageSize={limit} onPageChange={goToPage} onPageSizeChange={setLimit} />
          </div>
        </div>
    </section>
  )
}
