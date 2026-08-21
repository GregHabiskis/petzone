import { describe, expect, it } from 'vitest'
import { Shipping } from './Shipping'

const validate = (Shipping.fields[0] as unknown as { validate: (value: unknown) => true | string }).validate

describe('Shipping global validation', () => {
  it('accepts valid distinct areas', () => {
    expect(validate([{ area: 'Khulna' }, { area: 'Gopalganj' }, { area: 'ঢাকা' }])).toBe(true)
  })

  it('rejects blank entry', () => {
    const result = validate([{ area: 'Khulna' }, { area: '   ' }])
    expect(typeof result).toBe('string')
    expect(String(result)).toMatch(/Area 2/i)
  })

  it('rejects empty string', () => {
    const result = validate([{ area: '' }])
    expect(typeof result).toBe('string')
  })

  it('rejects duplicate case-insensitive Latin', () => {
    const result = validate([{ area: 'Khulna' }, { area: 'khulna' }])
    expect(typeof result).toBe('string')
    expect(String(result)).toMatch(/duplicate/i)
  })

  it('rejects duplicate with whitespace variation', () => {
    const result = validate([{ area: 'Dhaka Division' }, { area: '  Dhaka   Division  ' }])
    expect(typeof result).toBe('string')
    expect(String(result)).toMatch(/duplicate/i)
  })

  it('allows different Bengali areas', () => {
    expect(validate([{ area: 'খুলনা' }, { area: 'ঢাকা' }])).toBe(true)
  })

  it('rejects duplicate Bengali with same form', () => {
    const result = validate([{ area: 'খুলনা' }, { area: 'খুলনা' }])
    expect(typeof result).toBe('string')
  })

  it('trims and still detects duplicate', () => {
    const result = validate([{ area: ' Khulna ' }, { area: 'Khulna' }])
    expect(typeof result).toBe('string')
  })

  it('allows empty array (no areas configured)', () => {
    expect(validate([])).toBe(true)
    expect(validate(undefined)).toBe(true)
  })

  it('preserves Bengali/Unicode — validated entry passes', () => {
    expect(validate([{ area: 'Sonadanga' }, { area: 'খুলনা সদর' }])).toBe(true)
  })
})
