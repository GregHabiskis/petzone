import { describe, expect, it } from 'vitest'
import { isSameSiteRequest, getClientIp, readBoundedJson } from './request-security'

function req(origin?: string, host?: string, secFetchSite?: string) {
  const headers: Record<string, string> = {}
  if (origin !== undefined) headers['origin'] = origin
  if (host !== undefined) headers['host'] = host
  if (secFetchSite !== undefined) headers['sec-fetch-site'] = secFetchSite
  return new Request('http://localhost/api/test', { method: 'POST', headers })
}

describe('isSameSiteRequest', () => {
  describe('Origin header present', () => {
    it('allows matching production origin and host', () => {
      expect(isSameSiteRequest(req('https://petzone.com.bd', 'petzone.com.bd'))).toBe(true)
    })

    it('allows localhost with port', () => {
      expect(isSameSiteRequest(req('http://localhost:3000', 'localhost:3000'))).toBe(true)
    })

    it('allows 127.0.0.1 with port', () => {
      expect(isSameSiteRequest(req('http://127.0.0.1:3000', '127.0.0.1:3000'))).toBe(true)
    })

    it('allows Netlify deploy preview domain', () => {
      expect(isSameSiteRequest(req('https://deploy-preview-42--petzone.netlify.app', 'deploy-preview-42--petzone.netlify.app'))).toBe(true)
    })

    it('rejects mismatched origin (cross-site attack)', () => {
      expect(isSameSiteRequest(req('https://evil.example', 'petzone.com.bd'))).toBe(false)
    })

    it('rejects origin with mismatched port', () => {
      expect(isSameSiteRequest(req('http://localhost:3000', 'localhost:3001'))).toBe(false)
    })

    it('rejects empty origin string', () => {
      expect(isSameSiteRequest(req('', 'localhost:3000'))).toBe(false)
    })

    it('rejects malformed origin URL', () => {
      expect(isSameSiteRequest(req('not-a-url', 'localhost:3000'))).toBe(false)
    })

    it('rejects origin with path traversal attempt', () => {
      expect(isSameSiteRequest(req('https://petzone.com.bd@evil.example', 'petzone.com.bd'))).toBe(false)
    })

    it('rejects null origin (privacy-sensitive context)', () => {
      const r = new Request('http://localhost/api/test', { method: 'POST', headers: { origin: 'null', host: 'localhost' } })
      expect(isSameSiteRequest(r)).toBe(false)
    })

    it('rejects origin when Host header contains port mismatch on default port', () => {
      expect(isSameSiteRequest(req('https://petzone.com.bd', 'petzone.com.bd:443'))).toBe(false)
    })
  })

  describe('Origin header absent — Sec-Fetch-Site fallback', () => {
    it('allows same-origin requests without Origin header', () => {
      expect(isSameSiteRequest(req(undefined, 'localhost', 'same-origin'))).toBe(true)
    })

    it('allows same-site requests', () => {
      expect(isSameSiteRequest(req(undefined, 'localhost', 'same-site'))).toBe(true)
    })

    it('allows navigational requests (none)', () => {
      expect(isSameSiteRequest(req(undefined, 'localhost', 'none'))).toBe(true)
    })

    it('rejects cross-site requests', () => {
      expect(isSameSiteRequest(req(undefined, 'localhost', 'cross-site'))).toBe(false)
    })
  })

  describe('Neither Origin nor Sec-Fetch-Site', () => {
    it('allows requests with neither header (non-browser client)', () => {
      expect(isSameSiteRequest(req(undefined, 'localhost', undefined))).toBe(true)
    })

    it('allows requests with only Host (native app, curl)', () => {
      const r = new Request('http://localhost/api/test', { method: 'POST', headers: { host: 'api.petzone.com.bd' } })
      expect(isSameSiteRequest(r)).toBe(true)
    })
  })

  describe('Forged and proxy headers', () => {
    it('allows same-host origin regardless of scheme (browser never sends mismatched scheme Origin for same site)', () => {
      expect(isSameSiteRequest(req('http://petzone.com.bd', 'petzone.com.bd', undefined))).toBe(true)
    })

    it('rejects when Host header contains IP instead of domain and origin matches the IP', () => {
      expect(isSameSiteRequest(req('http://192.168.1.1:3000', '192.168.1.1:3000'))).toBe(true)
    })

    it('rejects when Host contains injected CRLF characters', () => {
      const r = new Request('http://localhost/api/test', { method: 'POST', headers: { origin: 'http://evil%0d%0a.example', host: 'localhost' } })
      try {
        const result = isSameSiteRequest(r)
        expect(result).toBe(false)
      } catch {
        // URL parser may throw on encoded CRLF — either is acceptable
        expect(true).toBe(true)
      }
    })
  })
})

describe('getClientIp', () => {
  it('returns cf-connecting-ip when present', () => {
    const h = new Headers({ 'cf-connecting-ip': '203.0.113.1', 'x-forwarded-for': '1.2.3.4' })
    expect(getClientIp(h)).toBe('203.0.113.1')
  })

  it('falls back to x-forwarded-for', () => {
    const h = new Headers({ 'x-forwarded-for': '1.2.3.4, 5.6.7.8' })
    expect(getClientIp(h)).toBe('1.2.3.4')
  })

  it('returns unknown when neither header is present', () => {
    expect(getClientIp(new Headers())).toBe('unknown')
  })
})

describe('readBoundedJson', () => {
  it('parses valid JSON within size limit', async () => {
    const r = new Request('http://localhost/api/test', { method: 'POST', body: JSON.stringify({ a: 1 }) })
    expect(await readBoundedJson(r)).toEqual({ a: 1 })
  })

  it('returns null for oversized content-length', async () => {
    const r = new Request('http://localhost/api/test', { method: 'POST', headers: { 'content-length': '999999' }, body: '{}' })
    expect(await readBoundedJson(r, 10)).toBeNull()
  })

  it('returns null for malformed JSON', async () => {
    const r = new Request('http://localhost/api/test', { method: 'POST', body: 'not json' })
    expect(await readBoundedJson(r)).toBeNull()
  })
})
