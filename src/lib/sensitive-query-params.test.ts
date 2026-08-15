import { describe, expect, it } from 'vitest'
import { sanitizeSensitiveAuthSearch } from './sensitive-query-params'

describe('sensitive authentication query parameters', () => {
  it('removes token variants while preserving legitimate filters', () => {
    expect(sanitizeSensitiveAuthSearch('?q=cat&token=secret&reset_token=reset&verification-token=verify&page=2')).toBe('q=cat&page=2')
  })
})
