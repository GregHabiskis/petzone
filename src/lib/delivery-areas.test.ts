import { describe, expect, it } from 'vitest'
import {
  formatDeliveryUnavailableMessage,
  isAreaInAddress,
  isDeliveryUnavailable,
  normalizeAreaInput,
  normalizeForMatch,
  sanitizeUnavailableAreas,
} from './delivery-areas'

describe('delivery-areas', () => {
  describe('normalizeAreaInput', () => {
    it('trims and collapses whitespace, preserves case', () => {
      expect(normalizeAreaInput('  Khulna  Sadar  ')).toBe('Khulna Sadar')
      expect(normalizeAreaInput('\tDhaka\tDivision\n')).toBe('Dhaka Division')
    })
    it('normalizes Unicode NFC', () => {
      const decomposed = 'e\u0301' // e + combining acute
      expect(normalizeAreaInput(decomposed)).toBe('é')
    })
    it('preserves Bengali', () => {
      expect(normalizeAreaInput('  খুলনা  ')).toBe('খুলনা')
    })
  })

  describe('normalizeForMatch', () => {
    it('lowercases Latin and strips punctuation', () => {
      expect(normalizeForMatch('Khulna,')).toBe('khulna')
      expect(normalizeForMatch('House 10, Sonadanga, Khulna')).toBe('house 10 sonadanga khulna')
    })
    it('preserves Bengali while lowercasing Latin', () => {
      expect(normalizeForMatch('Khulna খুলনা')).toBe('khulna খুলনা')
    })
  })

  describe('sanitizeUnavailableAreas', () => {
    it('extracts normalized areas', () => {
      expect(sanitizeUnavailableAreas([{ area: ' Khulna ' }, { area: 'Gopalganj' }, { area: '' }, { area: null }])).toEqual([
        'Khulna',
        'Gopalganj',
      ])
    })
    it('returns empty for non-array', () => {
      expect(sanitizeUnavailableAreas(null)).toEqual([])
      expect(sanitizeUnavailableAreas(undefined)).toEqual([])
    })
  })

  describe('isAreaInAddress — matching', () => {
    it('Test 1 — exact city match', () => {
      expect(isAreaInAddress('Khulna', 'Khulna')).toBe(true)
    })
    it('Test 2 — case insensitivity', () => {
      expect(isAreaInAddress('Khulna', 'khulna')).toBe(true)
      expect(isAreaInAddress('khulna', 'KHULNA')).toBe(true)
    })
    it('Test 3 — area inside full address', () => {
      expect(isAreaInAddress('Sonadanga', 'House 10, Sonadanga, Khulna')).toBe(true)
    })
    it('Test 4 — division multi-word', () => {
      expect(isAreaInAddress('Dhaka Division', 'Dhaka Division')).toBe(true)
      expect(isAreaInAddress('Dhaka Division', 'Dhaka  Division')).toBe(true) // collapsed whitespace
    })
    it('Test 5 — Bengali match', () => {
      expect(isAreaInAddress('খুলনা', 'খুলনা')).toBe(true)
      expect(isAreaInAddress('খুলনা', 'বাড়ি ১০, খুলনা সদর')).toBe(true)
    })
    it('Test — punctuation normalization', () => {
      expect(isAreaInAddress('Khulna', 'Khulna, Sadar')).toBe(true)
      expect(isAreaInAddress('Dhaka Division', 'Dhaka Division, Bangladesh')).toBe(true)
    })
    it('Test 6 — unrelated address not blocked', () => {
      expect(isAreaInAddress('Khulna', 'Gopalganj')).toBe(false)
    })
    it('Test 7 — avoid false positive substring', () => {
      expect(isAreaInAddress('Khulna', 'Alkhulna')).toBe(false)
      expect(isAreaInAddress('Khulna', 'Khulnakhola')).toBe(false)
      expect(isAreaInAddress('Gopalganj', 'Gopalganjpur')).toBe(false)
      // Should match when distinct word with boundary
      expect(isAreaInAddress('Khulna', 'Khulna Sadar')).toBe(true)
      expect(isAreaInAddress('Khulna', 'South Khulna')).toBe(true)
    })
    it('Test 7 — unicode boundary', () => {
      expect(isAreaInAddress('খুলনা', 'খুলনাসদর')).toBe(false)
      expect(isAreaInAddress('খুলনা', 'খুলনা সদর')).toBe(true)
    })
  })

  describe('isDeliveryUnavailable', () => {
    it('Test 8 — empty list never blocks', () => {
      expect(isDeliveryUnavailable({ streetAddress: 'Khulna', city: 'Khulna' }, [])).toBe(false)
    })
    it('Test 1 — exact city via city field', () => {
      expect(isDeliveryUnavailable({ city: 'Khulna' }, ['Khulna'])).toBe(true)
    })
    it('Test 3 — area inside streetAddress', () => {
      expect(isDeliveryUnavailable({ streetAddress: 'House 10, Sonadanga, Khulna' }, ['Sonadanga'])).toBe(true)
    })
    it('Test 6 — unrelated not blocked', () => {
      expect(isDeliveryUnavailable({ city: 'Gopalganj', streetAddress: 'Model School Road' }, ['Khulna'])).toBe(false)
    })
    it('Test 9 — multiple areas, one matches => blocked', () => {
      expect(
        isDeliveryUnavailable({ city: 'Sonadanga' }, ['Khulna', 'Gopalganj', 'Sonadanga', 'Dhaka Division']),
      ).toBe(true)
    })
    it('does not check postalCode', () => {
      // postalCode not part of input — should not block even if it equals area
      expect(isDeliveryUnavailable({ streetAddress: '123 Main', city: 'Dhaka' }, ['1207'])).toBe(false)
    })
    it('only checks streetAddress and city', () => {
      // Even if area matches postal area, but not in those fields, not blocked
      expect(isDeliveryUnavailable({ streetAddress: '123 Main St', city: 'Dhaka' }, ['Khulna'])).toBe(false)
    })
  })

  describe('formatDeliveryUnavailableMessage', () => {
    it('lists ALL configured areas', () => {
      const msg = formatDeliveryUnavailableMessage(['Khulna', 'Gopalganj', 'Sonadanga'])
      expect(msg).toContain('Khulna, Gopalganj, Sonadanga')
      expect(msg).toMatch(/^We’re sorry/)
      expect(msg).toContain('home delivery is currently unavailable')
      expect(msg).toContain('Please use a different delivery address or choose to pick up your order from our shop.')
    })
    it('returns empty for no areas', () => {
      expect(formatDeliveryUnavailableMessage([])).toBe('')
    })
    it('trims and filters empty', () => {
      expect(formatDeliveryUnavailableMessage([' Khulna ', ''])).toBe(
        'We’re sorry, but home delivery is currently unavailable in the following areas: Khulna. Please use a different delivery address or choose to pick up your order from our shop.',
      )
    })
  })
})
