'use client'

import Link from 'next/link'
import { Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { formatBDT } from '@/lib/commerce'
import type { StorefrontSearchProduct } from '@/lib/storefront-products'
import { StorefrontImage } from './storefront-image'

type ProductSearchProps = {
  products?: StorefrontSearchProduct[]
}

const DEBOUNCE_MS = 200
const MAX_RESULTS = 5

export function ProductSearch({ products }: ProductSearchProps) {
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [remoteResults, setRemoteResults] = useState<StorefrontSearchProduct[]>([])
  const [remoteQuery, setRemoteQuery] = useState('')
  const [focused, setFocused] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    if (products || debouncedQuery.length < 2) return

    const controller = new AbortController()
    fetch(`/api/store/search?q=${encodeURIComponent(debouncedQuery)}`, {
      credentials: 'omit',
      signal: controller.signal,
    })
      .then(async (response) => response.ok ? response.json() as Promise<{ products?: StorefrontSearchProduct[] }> : { products: [] })
      .then((result) => {
        if (controller.signal.aborted) return
        setRemoteResults(Array.isArray(result.products) ? result.products : [])
        setRemoteQuery(debouncedQuery)
      })
      .catch(() => undefined)
    return () => controller.abort()
  }, [debouncedQuery, products])

  const results = useMemo(() => {
    if (debouncedQuery.length < 2) return []
    if (!products) return remoteQuery === debouncedQuery ? remoteResults : []
    const needle = debouncedQuery.toLocaleLowerCase()
    return products.filter((product) => [
      product.name,
      product.brand,
      product.category,
      ...(product.petTypes ?? []),
    ].some((value) => value.toLocaleLowerCase().includes(needle))).slice(0, MAX_RESULTS)
  }, [debouncedQuery, products, remoteQuery, remoteResults])

  const showPanel = focused && !dismissed && debouncedQuery.length >= 2
  const activeProduct = activeIndex >= 0 ? results[activeIndex] : undefined

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setDismissed(true)
      setActiveIndex(-1)
      return
    }
    if (!showPanel || results.length === 0) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => (index + 1) % results.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) => index <= 0 ? results.length - 1 : index - 1)
    } else if (event.key === 'Enter' && activeProduct) {
      event.preventDefault()
      document.querySelector<HTMLAnchorElement>(`#product-search-option-${activeProduct.id} a`)?.click()
    }
  }

  return <form className="header-search product-search" action="/shop" role="search" data-od-id="global-search">
    <Search aria-hidden="true" />
    <input
      name="q"
      value={query}
      role="combobox"
      aria-label="Search products"
      aria-autocomplete="list"
      aria-controls="product-search-results"
      aria-expanded={showPanel}
      aria-activedescendant={activeProduct ? `product-search-option-${activeProduct.id}` : undefined}
      autoComplete="off"
      placeholder="Search food, medicine, toys or brands"
      onChange={(event) => {
        setQuery(event.target.value)
        setDismissed(false)
        setActiveIndex(-1)
      }}
      onFocus={() => {
        setFocused(true)
        setDismissed(false)
      }}
      onBlur={() => window.setTimeout(() => setFocused(false), 150)}
      onKeyDown={handleKeyDown}
    />
    {showPanel && <div className="product-search-panel">
      {results.length > 0 ? <ul id="product-search-results" role="listbox" aria-label="Product suggestions">
        {results.map((product, index) => <li
          id={`product-search-option-${product.id}`}
          role="option"
          aria-selected={index === activeIndex}
          className={index === activeIndex ? 'is-active' : ''}
          key={product.id}
        >
          <Link href={`/product/${product.slug}`} onMouseDown={(event) => event.preventDefault()}>
            <StorefrontImage src={product.image} alt="" width={56} height={56} />
            <span><strong>{product.name}</strong><small>{product.brand}</small></span>
            <b>{formatBDT(product.price)}</b>
          </Link>
        </li>)}
      </ul> : <p className="product-search-empty">No products found</p>}
    </div>}
  </form>
}
