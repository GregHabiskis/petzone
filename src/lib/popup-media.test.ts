import { describe, expect, it } from 'vitest'
import { POPUP_MEDIA_MAX_BYTES, validatePopupMediaFile } from './popup-media'

const validFile = { name: 'offer.webp', mimetype: 'image/webp', size: POPUP_MEDIA_MAX_BYTES }

describe('popup media validation', () => {
  it('accepts supported images at the exact size limit', () => {
    expect(validatePopupMediaFile(validFile)).toBe(true)
  })

  it('rejects unsupported, oversized, incomplete, and malformed files', () => {
    expect(validatePopupMediaFile({ ...validFile, mimetype: 'image/gif' })).toContain('WebP')
    expect(validatePopupMediaFile({ ...validFile, size: POPUP_MEDIA_MAX_BYTES + 1 })).toContain('300 KB')
    expect(validatePopupMediaFile({ ...validFile, truncated: true })).toContain('complete')
    expect(validatePopupMediaFile({ ...validFile, size: -1 })).toContain('required')
  })
})
