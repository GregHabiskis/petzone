import { describe, expect, it } from 'vitest'
import {
  calculatePopupExpiresAt,
  isPopupCurrentlyEligible,
  normalizePopupPath,
  resolvePopupTarget,
  selectHighestPriorityPopup,
  validatePopupDestination,
} from './popup'

describe('popup targeting and scheduling', () => {
  it('normalizes paths and excludes private or unsupported routes', () => {
    expect(normalizePopupPath('///shop///?pet=Cat')).toBe('/shop')
    expect(resolvePopupTarget('/checkout')).toEqual({ kind: 'excluded' })
    expect(resolvePopupTarget('/api/store/popups')).toEqual({ kind: 'excluded' })
    expect(resolvePopupTarget('/unknown')).toEqual({ kind: 'excluded' })
  })

  it('matches public page, product, and blog targets', () => {
    expect(resolvePopupTarget('/')).toEqual({ kind: 'public', locations: ['global', 'homepage'] })
    expect(resolvePopupTarget('/shop')).toEqual({ kind: 'public', locations: ['global', 'shop'] })
    expect(resolvePopupTarget('/product/cat%20food')).toEqual({ kind: 'public', locations: ['global', 'product'], productSlug: 'cat food' })
    expect(resolvePopupTarget('/blog/cat-care')).toEqual({ kind: 'public', locations: ['global'] })
  })

  it('uses calendar-aware expiry for months and exact open expiry boundaries', () => {
    expect(calculatePopupExpiresAt('2026-01-31T12:00:00.000Z', 'months', 1)).toBe('2026-02-28T12:00:00.000Z')
    expect(calculatePopupExpiresAt('2026-01-01T12:00:00.000Z', 'weeks', 2)).toBe('2026-01-15T12:00:00.000Z')
    expect(calculatePopupExpiresAt('2026-01-01T12:00:00.000Z', 'permanent', null)).toBeNull()

    const schedule = {
      active: true,
      startAt: '2026-01-01T00:00:00.000Z',
      durationType: 'days' as const,
      expiresAt: '2026-01-02T00:00:00.000Z',
    }
    expect(isPopupCurrentlyEligible(schedule, new Date('2025-12-31T23:59:59.000Z'))).toBe(false)
    expect(isPopupCurrentlyEligible(schedule, new Date('2026-01-01T00:00:00.000Z'))).toBe(true)
    expect(isPopupCurrentlyEligible(schedule, new Date('2026-01-02T00:00:00.000Z'))).toBe(false)
  })

  it('selects higher priority, then newer, then deterministic IDs', () => {
    expect(selectHighestPriorityPopup([
      { id: 'old', priority: 10, createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'new', priority: 10, createdAt: '2026-01-02T00:00:00.000Z' },
      { id: 'highest', priority: 11, createdAt: '2025-01-01T00:00:00.000Z' },
    ])?.id).toBe('highest')
    expect(selectHighestPriorityPopup([
      { id: 'b', priority: 1 },
      { id: 'a', priority: 1 },
    ])?.id).toBe('a')
  })

  it('rejects unsafe popup destinations, including browser backslash normalization', () => {
    expect(validatePopupDestination('/offer-zone')).toBe(true)
    expect(validatePopupDestination('https://example.com/promo')).toBe(true)
    expect(validatePopupDestination('javascript:alert(1)')).not.toBe(true)
    expect(validatePopupDestination('/\\evil.example')).not.toBe(true)
  })
})
