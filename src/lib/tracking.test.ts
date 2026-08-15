import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Product } from './commerce'
import {
  analyticsItem,
  configureAnalytics,
  normalizeGA4ID,
  normalizeGTMID,
  normalizeMetaPixelID,
  notifyAnalyticsReady,
  safeSearchTerm,
  sanitizeAnalyticsSearch,
  trackPageView,
  trackEcommerceEvent,
} from './tracking'

const product: Product = {
  id: 'product-1',
  slug: 'cat-food',
  sku: 'CAT-1',
  name: 'Cat Food',
  brand: 'Pet Zone',
  category: 'Cat',
  price: 500,
  weightGrams: 1_000,
  image: '/cat-food.jpg',
  inStock: true,
}

describe('analytics identifier normalization', () => {
  it('accepts IDs or pasted tracking URLs/snippets', () => {
    expect(normalizeGA4ID('G-ABC123XYZ')).toBe('G-ABC123XYZ')
    expect(normalizeGA4ID('https://www.googletagmanager.com/gtag/js?id=G-ABC123XYZ')).toBe('G-ABC123XYZ')
    expect(normalizeGTMID('https://www.googletagmanager.com/gtm.js?id=GTM-AB12CD')).toBe('GTM-AB12CD')
    expect(normalizeMetaPixelID('123456789012345')).toBe('123456789012345')
    expect(normalizeMetaPixelID('https://www.facebook.com/tr?id=123456789012345&ev=PageView')).toBe('123456789012345')
  })

  it('rejects values that do not contain the requested tracker ID', () => {
    expect(normalizeGA4ID('GTM-ABC123')).toBeUndefined()
    expect(normalizeGTMID('G-ABC123')).toBeUndefined()
    expect(normalizeMetaPixelID('https://example.com/2026/report')).toBeUndefined()
  })
})

describe('ecommerce analytics', () => {
  beforeEach(() => {
    configureAnalytics(null)
    localStorage.clear()
    sessionStorage.clear()
    delete (window as typeof window & { dataLayer?: unknown[] }).dataLayer
    delete (window as typeof window & { gtag?: unknown }).gtag
    delete (window as typeof window & { fbq?: unknown }).fbq
  })

  it('maps commerce data without customer details', () => {
    expect(analyticsItem({ product, quantity: 2 })).toEqual({
      item_id: 'CAT-1',
      item_name: 'Cat Food',
      item_brand: 'Pet Zone',
      item_category: 'Cat',
      price: 500,
      quantity: 2,
    })
  })

  it('does not queue or dispatch events without affirmative consent', () => {
    configureAnalytics({ gtmID: 'GTM-TEST1' })
    trackEcommerceEvent({ name: 'view_item', currency: 'BDT', value: 500, items: [analyticsItem({ product, quantity: 1 })] })
    expect((window as typeof window & { dataLayer?: unknown[] }).dataLayer).toBeUndefined()

    localStorage.setItem('petzone-analytics-consent-v1', 'accepted')
    trackEcommerceEvent({ name: 'add_to_cart', currency: 'BDT', value: 500, items: [analyticsItem({ product, quantity: 1 })] })
    expect((window as typeof window & { dataLayer?: unknown[] }).dataLayer).toEqual([
      { event: 'add_to_cart', ecommerce: { currency: 'BDT', value: 500, items: [analyticsItem({ product, quantity: 1 })] } },
    ])
  })

  it('does not initialize or dispatch anything when no tracker is configured', () => {
    localStorage.setItem('petzone-analytics-consent-v1', 'accepted')
    const dataLayer = [{ event: 'existing' }]
    const gtag = vi.fn()
    const fbq = vi.fn()
    Object.assign(window, { dataLayer, gtag, fbq })
    configureAnalytics({})

    trackPageView('/reset-password', 'token=secret')
    trackEcommerceEvent({ name: 'view_item', currency: 'BDT', value: 500, items: [analyticsItem({ product, quantity: 1 })] })

    expect(dataLayer).toEqual([{ event: 'existing' }])
    expect(gtag).not.toHaveBeenCalled()
    expect(fbq).not.toHaveBeenCalled()
    expect(document.cookie).toBe('')
  })

  it('dispatches direct GA4 and Meta events without using GTM', () => {
    localStorage.setItem('petzone-analytics-consent-v1', 'accepted')
    const gtag = vi.fn()
    const fbq = vi.fn()
    Object.assign(window, { gtag, fbq })
    configureAnalytics({ ga4ID: 'G-TEST123', metaPixelID: '123456789' })

    trackEcommerceEvent({ name: 'begin_checkout', currency: 'BDT', value: 500, items: [analyticsItem({ product, quantity: 1 })] })

    expect(gtag).toHaveBeenCalledWith('event', 'begin_checkout', expect.objectContaining({ currency: 'BDT', value: 500 }))
    expect(fbq).toHaveBeenCalledWith('track', 'InitiateCheckout', expect.objectContaining({ currency: 'BDT', value: 500 }))
  })

  it('tracks one direct pageview per navigation, including a return to an earlier URL', () => {
    localStorage.setItem('petzone-analytics-consent-v1', 'accepted')
    const gtag = vi.fn()
    const fbq = vi.fn()
    Object.assign(window, { gtag, fbq })
    configureAnalytics({ ga4ID: 'G-TEST123', metaPixelID: '123456789' })

    trackPageView('/shop')
    trackPageView('/product/example')
    trackPageView('/shop')

    expect(gtag.mock.calls.filter(([method, name]) => method === 'event' && name === 'page_view')).toHaveLength(3)
    expect(fbq.mock.calls.filter(([method, name]) => method === 'track' && name === 'PageView')).toHaveLength(3)
    expect(gtag).toHaveBeenNthCalledWith(1, 'event', 'page_view', expect.objectContaining({ page_path: '/shop' }))
    expect(gtag).toHaveBeenNthCalledWith(3, 'event', 'page_view', expect.objectContaining({ page_path: '/shop' }))
  })

  it('never includes authentication tokens in analytics page URLs', () => {
    localStorage.setItem('petzone-analytics-consent-v1', 'accepted')
    const gtag = vi.fn()
    Object.assign(window, { gtag })
    configureAnalytics({ ga4ID: 'G-TEST123' })

    expect(sanitizeAnalyticsSearch('q=cat&token=secret&reset-token=reset&page=2')).toBe('q=cat&page=2')
    trackPageView('/reset-password', 'token=secret&next=%2Faccount')

    const payload = gtag.mock.calls[0]?.[2]
    expect(payload.page_path).toBe('/reset-password?next=%2Faccount')
    expect(payload.page_location).toBe(`${window.location.origin}/reset-password?next=%2Faccount`)
    expect(JSON.stringify(payload)).not.toContain('secret')
  })

  it('does not queue direct pageviews before consent and leaves pageviews to GTM', () => {
    const gtag = vi.fn()
    const fbq = vi.fn()
    Object.assign(window, { gtag, fbq })
    configureAnalytics({ ga4ID: 'G-TEST123', metaPixelID: '123456789' })
    trackPageView('/shop')
    expect(gtag).not.toHaveBeenCalled()
    expect(fbq).not.toHaveBeenCalled()

    localStorage.setItem('petzone-analytics-consent-v1', 'accepted')
    configureAnalytics({ gtmID: 'GTM-TEST12', ga4ID: 'G-TEST123', metaPixelID: '123456789' })
    trackPageView('/shop')
    expect((window as typeof window & { dataLayer?: unknown[] }).dataLayer).toBeUndefined()
    expect(gtag).not.toHaveBeenCalled()
    expect(fbq).not.toHaveBeenCalled()
  })

  it('flushes a consented initial pageview when direct scripts become ready', () => {
    localStorage.setItem('petzone-analytics-consent-v1', 'accepted')
    configureAnalytics({ ga4ID: 'G-TEST123', metaPixelID: '123456789' })
    trackPageView('/shop')

    const gtag = vi.fn()
    const fbq = vi.fn()
    Object.assign(window, { gtag, fbq })
    notifyAnalyticsReady()

    expect(gtag).toHaveBeenCalledWith('event', 'page_view', expect.objectContaining({ page_path: '/shop' }))
    expect(fbq).toHaveBeenCalledWith('track', 'PageView')
  })

  it('rejects search terms that may contain PII', () => {
    expect(safeSearchTerm('cat food')).toBe('cat food')
    expect(safeSearchTerm('greg@example.com')).toBeUndefined()
    expect(safeSearchTerm('01787101001')).toBeUndefined()
    expect(safeSearchTerm('PZ-20260726-1234')).toBeUndefined()
  })
})
