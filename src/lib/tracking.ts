import { cartItemPrice, type CartItem } from './commerce'
import { sanitizeSensitiveAuthSearch } from './sensitive-query-params'

export const ANALYTICS_CONSENT_KEY = 'petzone-analytics-consent-v1'

export type AnalyticsItem = {
  item_id: string
  item_name: string
  item_brand: string
  item_category: string
  item_variant?: string
  price: number
  quantity: number
}

type CommerceEvent = {
  name: 'view_item' | 'add_to_cart' | 'remove_from_cart' | 'begin_checkout'
  currency: 'BDT'
  value: number
  items: AnalyticsItem[]
}

type PurchaseEvent = {
  name: 'purchase'
  transaction_id: string
  currency: 'BDT'
  value: number
  shipping: number
  items: AnalyticsItem[]
}

type SearchEvent = {
  name: 'search'
  search_term: string
  result_count: number
}

export type EcommerceEvent = CommerceEvent | PurchaseEvent | SearchEvent
type AnalyticsConfig = { ga4ID?: string; gtmID?: string; metaPixelID?: string }
type PendingEvent = { event: EcommerceEvent; gaSent?: boolean; metaSent?: boolean }
type PendingPageView = { pathname: string; search: string; pageLocation: string; pageTitle: string; gaSent?: boolean; metaSent?: boolean }

type AnalyticsWindow = Window & {
  dataLayer?: unknown[]
  gtag?: (...args: unknown[]) => void
  fbq?: (...args: unknown[]) => void
  __petzoneGa4Initialized?: boolean
  __petzoneMetaPixelInitialized?: boolean
}

let analyticsConfig: AnalyticsConfig | null = null
let pendingEvents: PendingEvent[] = []
let pendingPageViews: PendingPageView[] = []

function hasConfiguredTracker(config: AnalyticsConfig | null): config is AnalyticsConfig {
  return Boolean(config?.ga4ID || config?.gtmID || config?.metaPixelID)
}

export function normalizeGA4ID(value: string | null | undefined): string | undefined {
  return value?.toUpperCase().match(/\bG-[A-Z0-9]{4,20}\b/)?.[0]
}

export function normalizeGTMID(value: string | null | undefined): string | undefined {
  return value?.toUpperCase().match(/\bGTM-[A-Z0-9]{4,20}\b/)?.[0]
}

export function normalizeMetaPixelID(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim()
  if (!trimmed) return undefined
  if (/^\d{5,20}$/.test(trimmed)) return trimmed
  return trimmed.match(/(?:[?&]id=|pixel(?:\s+id)?\D+)(\d{5,20})/i)?.[1]
}

export function analyticsItem(item: CartItem): AnalyticsItem {
  return {
    item_id: item.variant?.sku || item.product.sku || item.product.id,
    item_name: item.product.name,
    item_brand: item.product.brand,
    item_category: item.product.category,
    ...(item.variant ? { item_variant: item.variant.name } : {}),
    price: cartItemPrice(item),
    quantity: item.quantity,
  }
}

export function safeSearchTerm(value: string): string | undefined {
  const term = value.trim().replace(/\s+/g, ' ')
  if (!term || term.length > 100) return undefined
  if (/\b[^\s@]+@[^\s@]+\.[^\s@]+\b/.test(term)) return undefined
  if (/(?:\+?\d[\s().-]*){7,}/.test(term)) return undefined
  if (/\bPZ[-\s]?\d/i.test(term)) return undefined
  return term
}

export function sanitizeAnalyticsSearch(search: string): string {
  return sanitizeSensitiveAuthSearch(search)
}

export function configureAnalytics(config: AnalyticsConfig | null) {
  analyticsConfig = hasConfiguredTracker(config) ? config : null
  if (!analyticsConfig) {
    pendingEvents = []
    pendingPageViews = []
    return
  }
  flushAnalytics()
}

export function notifyAnalyticsReady() {
  flushAnalytics()
}

export function trackPageView(pathname: string, search = '') {
  if (typeof window === 'undefined' || !analyticsConfig || localStorage.getItem(ANALYTICS_CONSENT_KEY) !== 'accepted') return
  if (!pathname) return
  const [pathnameWithoutSearch, pathnameSearch = ''] = pathname.split('?', 2)
  const safePathname = pathnameWithoutSearch || '/'
  const safeSearch = sanitizeAnalyticsSearch([pathnameSearch, search].filter(Boolean).join('&'))
  const pagePath = `${safePathname}${safeSearch ? `?${safeSearch}` : ''}`
  pendingPageViews.push({
    pathname: safePathname,
    search: safeSearch,
    pageLocation: `${window.location.origin}${pagePath}`,
    pageTitle: document.title,
  })
  flushAnalytics()
}

export function trackEcommerceEvent(event: EcommerceEvent) {
  if (typeof window === 'undefined' || !analyticsConfig || localStorage.getItem(ANALYTICS_CONSENT_KEY) !== 'accepted') return
  if (event.name === 'purchase') {
    if (sessionStorage.getItem(`petzone-analytics-purchase:${event.transaction_id}`)) return
    if (pendingEvents.some((pending) => pending.event.name === 'purchase' && pending.event.transaction_id === event.transaction_id)) return
  }
  pendingEvents.push({ event })
  flushAnalytics()
}

function flushAnalytics() {
  flushPendingEvents()
  flushPendingPageViews()
}

function flushPendingEvents() {
  if (typeof window === 'undefined' || !analyticsConfig || localStorage.getItem(ANALYTICS_CONSENT_KEY) !== 'accepted') return
  const analyticsWindow = window as AnalyticsWindow
  pendingEvents = pendingEvents.filter((pending) => {
    if (analyticsConfig?.gtmID) {
      analyticsWindow.dataLayer ||= []
      analyticsWindow.dataLayer.push(gtmPayload(pending.event))
      markPurchaseSent(pending.event)
      return false
    }

    if (!analyticsConfig?.ga4ID) pending.gaSent = true
    else if (!pending.gaSent && analyticsWindow.gtag) {
      const { name, ...parameters } = pending.event
      analyticsWindow.gtag('event', name, parameters)
      pending.gaSent = true
    }

    if (!analyticsConfig?.metaPixelID) pending.metaSent = true
    else if (!pending.metaSent && analyticsWindow.fbq) {
      const [method, name] = metaEventName(pending.event.name)
      analyticsWindow.fbq(method, name, metaPayload(pending.event))
      pending.metaSent = true
    }

    const complete = pending.gaSent && pending.metaSent
    if (complete) markPurchaseSent(pending.event)
    return !complete
  })
}

function flushPendingPageViews() {
  if (typeof window === 'undefined' || !analyticsConfig || localStorage.getItem(ANALYTICS_CONSENT_KEY) !== 'accepted') return
  // GTM owns pageview behavior through its external container configuration.
  if (analyticsConfig.gtmID || (!analyticsConfig.ga4ID && !analyticsConfig.metaPixelID)) {
    pendingPageViews = []
    return
  }

  const analyticsWindow = window as AnalyticsWindow
  pendingPageViews = pendingPageViews.filter((pageView) => {
    if (!analyticsConfig?.ga4ID) pageView.gaSent = true
    else if (!pageView.gaSent && analyticsWindow.gtag) {
      const safeSearch = sanitizeAnalyticsSearch(pageView.search)
      const pagePath = `${pageView.pathname}${safeSearch ? `?${safeSearch}` : ''}`
      analyticsWindow.gtag('event', 'page_view', {
        page_path: pagePath,
        page_location: pageView.pageLocation,
        page_title: pageView.pageTitle,
      })
      pageView.gaSent = true
    }

    if (!analyticsConfig?.metaPixelID) pageView.metaSent = true
    else if (!pageView.metaSent && analyticsWindow.fbq) {
      analyticsWindow.fbq('track', 'PageView')
      pageView.metaSent = true
    }

    return !(pageView.gaSent && pageView.metaSent)
  })
}

function gtmPayload(event: EcommerceEvent) {
  const { name, ...parameters } = event
  if (name === 'search') return { event: name, ...parameters }
  return { event: name, ecommerce: parameters }
}

function metaEventName(name: EcommerceEvent['name']): ['track' | 'trackCustom', string] {
  if (name === 'view_item') return ['track', 'ViewContent']
  if (name === 'search') return ['track', 'Search']
  if (name === 'add_to_cart') return ['track', 'AddToCart']
  if (name === 'begin_checkout') return ['track', 'InitiateCheckout']
  if (name === 'purchase') return ['track', 'Purchase']
  return ['trackCustom', 'RemoveFromCart']
}

function metaPayload(event: EcommerceEvent) {
  if (event.name === 'search') return { search_string: event.search_term, result_count: event.result_count }
  return {
    currency: event.currency,
    value: event.value,
    content_ids: event.items.map((item) => item.item_id),
    contents: event.items.map((item) => ({ id: item.item_id, quantity: item.quantity, item_price: item.price })),
    ...(event.name === 'purchase' ? { transaction_id: event.transaction_id } : {}),
  }
}

function markPurchaseSent(event: EcommerceEvent) {
  if (event.name === 'purchase') sessionStorage.setItem(`petzone-analytics-purchase:${event.transaction_id}`, 'sent')
}
