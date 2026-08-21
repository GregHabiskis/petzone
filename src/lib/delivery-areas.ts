/**
 * Central utility for Delivery Unavailable Areas.
 * Keeps matching logic identical between client and server.
 */

// ---------------------------------------------------------------------------
// Normalization
// ---------------------------------------------------------------------------

export function normalizeAreaInput(value: string): string {
  // NFC + trim + collapse whitespace; preserve original casing for display.
  return value.normalize('NFC').trim().replace(/\s+/g, ' ')
}

/**
 * Normalize for comparison: NFC, trim, collapse whitespace,
 * replace punctuation with spaces, lower-case Latin.
 */
export function normalizeForMatch(value: string): string {
  const collapsed = value.normalize('NFC').trim().replace(/\s+/g, ' ')
  // Replace punctuation that commonly appears in addresses (commas, dots,
  // semicolons, colons, slashes, dashes, parentheses, etc.) with a single space.
  const withoutPunct = collapsed.replace(/[\p{P}\p{S}]+/gu, ' ')
  const recollapsed = withoutPunct.replace(/\s+/g, ' ').trim()
  return recollapsed.toLocaleLowerCase()
}

export function sanitizeUnavailableAreas(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const value = (row as Record<string, unknown>).area
    if (typeof value !== 'string') continue
    const normalized = normalizeAreaInput(value)
    if (normalized) out.push(normalized)
  }
  return out
}

// ---------------------------------------------------------------------------
// Matching — Unicode-aware phrase/boundary conscious
// ---------------------------------------------------------------------------

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function areaToRegExp(area: string): RegExp | null {
  const display = normalizeAreaInput(area)
  if (!display) return null
  const pattern = normalizeForMatch(display)
  if (!pattern) return null
  // Build pattern where original whitespace becomes \s+ and punctuation already
  // normalized to spaces. Keep escaped literal but allow flexible spacing.
  const tokens = pattern
    .split(' ')
    .filter(Boolean)
    .map((token) => escapeRegExp(token))
  if (!tokens.length) return null
  const inner = tokens.join('\\s+')
  // Boundary: not preceded/followed by letter or number (Unicode-aware)
  // Requires Node with lookbehind support (Node 22).
  return new RegExp(`(?<![\\p{L}\\p{N}])${inner}(?![\\p{L}\\p{N}])`, 'iu')
}

export function isAreaInAddress(area: string, addressPart: string): boolean {
  if (!area || !addressPart) return false
  const re = areaToRegExp(area)
  if (!re) return false
  const normalizedAddress = normalizeForMatch(addressPart)
  if (!normalizedAddress) return false
  return re.test(normalizedAddress)
}

export type DeliveryCheckInput = {
  streetAddress?: string | null
  city?: string | null
}

/**
 * Returns true when any delivery-unavailable area appears as a distinct
 * phrase in streetAddress or city. Postal code is intentionally NOT checked.
 */
export function isDeliveryUnavailable(
  input: DeliveryCheckInput,
  unavailableAreas: string[],
): boolean {
  const areas = unavailableAreas.map((area) => normalizeAreaInput(area)).filter(Boolean)
  if (!areas.length) return false
  const candidates = [input.streetAddress, input.city].filter(
    (value): value is string => typeof value === 'string' && value.trim().length > 0,
  )
  if (!candidates.length) return false
  for (const area of areas) {
    for (const candidate of candidates) {
      if (isAreaInAddress(area, candidate)) return true
    }
  }
  return false
}

export function findMatchedUnavailableArea(
  input: DeliveryCheckInput,
  unavailableAreas: string[],
): string | null {
  const areas = unavailableAreas.map((area) => normalizeAreaInput(area)).filter(Boolean)
  if (!areas.length) return null
  const candidates = [input.streetAddress, input.city].filter(
    (value): value is string => typeof value === 'string' && value.trim().length > 0,
  )
  for (const area of areas) {
    for (const candidate of candidates) {
      if (isAreaInAddress(area, candidate)) return area
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// User-facing message — lists ALL configured areas
// ---------------------------------------------------------------------------

export function formatDeliveryUnavailableMessage(areas: string[]): string {
  const sanitized = areas.map((area) => normalizeAreaInput(area)).filter(Boolean)
  if (!sanitized.length) return ''
  const list = sanitized.join(', ')
  return `We\u2019re sorry, but home delivery is currently unavailable in the following areas: ${list}. Please use a different delivery address or choose to pick up your order from our shop.`
}

export const DELIVERY_UNAVAILABLE_CODE = 'DELIVERY_UNAVAILABLE'
