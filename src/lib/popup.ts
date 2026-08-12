import { validateCMSHref } from '@/blocks/page-blocks'

export const POPUP_DISPLAY_LOCATIONS = [
  'homepage',
  'product',
  'shop',
  'blog',
  'vet-care',
  'offer-zone',
  'global',
] as const

export type PopupDisplayLocation = typeof POPUP_DISPLAY_LOCATIONS[number]

export const POPUP_DURATION_TYPES = ['days', 'weeks', 'months', 'permanent'] as const
export type PopupDurationType = typeof POPUP_DURATION_TYPES[number]

export type PopupTarget = {
  kind: 'public'
  locations: PopupDisplayLocation[]
  productSlug?: string
} | {
  kind: 'excluded'
}

export type PopupSchedule = {
  active: boolean
  startAt?: string | Date | null
  durationType: PopupDurationType
  expiresAt?: string | Date | null
}

export type PopupPriorityCandidate = {
  id: string | number
  priority?: number | null
  createdAt?: string | null
}

const PRIVATE_EXACT_ROUTES = new Set([
  '/cart',
  '/checkout',
  '/account',
  '/orders',
  '/track-order',
  '/register',
  '/login',
])

const PUBLIC_EXACT_ROUTES = new Map<string, PopupDisplayLocation>([
  ['/shop', 'shop'],
  ['/blog', 'blog'],
  ['/vet-care', 'vet-care'],
  ['/offer-zone', 'offer-zone'],
])

const PUBLIC_GLOBAL_ROUTES = new Set([
  '/',
  '/brands',
  '/about',
  '/return-and-refund-policy',
  '/terms-and-conditions',
  '/privacy-policy',
])

export function normalizePopupPath(pathname: string): string {
  const path = pathname.split('?', 1)[0] || '/'
  if (path === '/') return '/'
  return `/${path.replace(/^\/+|\/+$/g, '')}`
}

function safeDecode(value: string): string | undefined {
  try {
    return decodeURIComponent(value)
  } catch {
    return undefined
  }
}

export function resolvePopupTarget(pathname: string): PopupTarget {
  const path = normalizePopupPath(pathname)
  if (path.startsWith('/admin') || path.startsWith('/api') || path.startsWith('/_next') || PRIVATE_EXACT_ROUTES.has(path)) {
    return { kind: 'excluded' }
  }

  const productMatch = /^\/product\/([^/]+)$/.exec(path)
  if (productMatch) {
    const productSlug = safeDecode(productMatch[1])
    return productSlug ? { kind: 'public', locations: ['global', 'product'], productSlug } : { kind: 'excluded' }
  }

  const blogPostMatch = /^\/blog\/([^/]+)$/.exec(path)
  if (blogPostMatch && safeDecode(blogPostMatch[1])) return { kind: 'public', locations: ['global'] }
  if (path.startsWith('/blog/')) return { kind: 'excluded' }

  const exactLocation = PUBLIC_EXACT_ROUTES.get(path)
  if (exactLocation) return { kind: 'public', locations: ['global', exactLocation] }
  if (path === '/') return { kind: 'public', locations: ['global', 'homepage'] }
  if (PUBLIC_GLOBAL_ROUTES.has(path)) return { kind: 'public', locations: ['global'] }

  return { kind: 'excluded' }
}

function dateValue(value: string | Date | null | undefined): Date | undefined {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? undefined : new Date(value.getTime())
  if (typeof value !== 'string' || !value.trim()) return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date
}

function addCalendarMonths(start: Date, months: number): Date {
  const result = new Date(start.getTime())
  const day = result.getUTCDate()
  result.setUTCDate(1)
  result.setUTCMonth(result.getUTCMonth() + months)
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate()
  result.setUTCDate(Math.min(day, lastDay))
  return result
}

export function calculatePopupExpiresAt(
  startAt: string | Date | null | undefined,
  durationType: PopupDurationType,
  duration: number | null | undefined,
): string | null | undefined {
  if (durationType === 'permanent') return null
  const start = dateValue(startAt)
  if (!start || typeof duration !== 'number' || !Number.isInteger(duration) || duration <= 0) return undefined

  const expires = new Date(start.getTime())
  if (durationType === 'days') expires.setUTCDate(expires.getUTCDate() + duration)
  else if (durationType === 'weeks') expires.setUTCDate(expires.getUTCDate() + duration * 7)
  else expires.setTime(addCalendarMonths(expires, duration).getTime())
  return expires.toISOString()
}

export function isPopupCurrentlyEligible(schedule: PopupSchedule, now = new Date()): boolean {
  if (!schedule.active) return false
  const current = now.getTime()
  const start = dateValue(schedule.startAt)
  if (!start || current < start.getTime()) return false
  if (schedule.durationType === 'permanent') return true
  const expires = dateValue(schedule.expiresAt)
  return Boolean(expires && current < expires.getTime())
}

export function selectHighestPriorityPopup<T extends PopupPriorityCandidate>(candidates: readonly T[]): T | undefined {
  return [...candidates].sort((left, right) => {
    const priorityDifference = (right.priority ?? 0) - (left.priority ?? 0)
    if (priorityDifference) return priorityDifference
    const createdDifference = (Date.parse(right.createdAt || '') || 0) - (Date.parse(left.createdAt || '') || 0)
    if (createdDifference) return createdDifference
    return String(left.id).localeCompare(String(right.id))
  })[0]
}

export function validatePopupDestination(value: string | null | undefined): true | string {
  if (!value?.trim()) return true
  return validateCMSHref(value)
}

export function isPopupDuration(value: unknown): value is PopupDurationType {
  return typeof value === 'string' && POPUP_DURATION_TYPES.includes(value as PopupDurationType)
}

export function isPopupDisplayLocation(value: unknown): value is PopupDisplayLocation {
  return typeof value === 'string' && POPUP_DISPLAY_LOCATIONS.includes(value as PopupDisplayLocation)
}
