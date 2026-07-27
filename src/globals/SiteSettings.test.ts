import { describe, expect, it } from 'vitest'
import { SiteSettings } from './SiteSettings'

describe('SiteSettings access', () => {
  it('allows public reads but restricts updates to staff users', () => {
    expect(SiteSettings.access?.read?.({ req: { user: null } } as never)).toBe(true)
    expect(SiteSettings.access?.update?.({ req: { user: { collection: 'customers', id: 7 } } } as never)).toBe(false)
    expect(SiteSettings.access?.update?.({ req: { user: { collection: 'users', role: 'editor', id: 2 } } } as never)).toBe(true)
  })

  it('exposes only explicit presentation copy and validates footer links', () => {
    const uiCopy = SiteSettings.fields.find((field) => 'name' in field && field.name === 'uiCopy')
    const footerSettings = SiteSettings.fields.find((field) => 'name' in field && field.name === 'footerSettings')

    expect(uiCopy).toMatchObject({ type: 'group' })
    expect('fields' in uiCopy! && uiCopy.fields.map((field) => 'name' in field ? field.name : undefined)).toEqual([
      'goToTopLabel',
      'whatsappLabel',
      'analyticsAcceptLabel',
      'analyticsDeclineLabel',
    ])

    expect(footerSettings).toMatchObject({ type: 'group' })
    const columns = 'fields' in footerSettings! && footerSettings.fields.find((field) => 'name' in field && field.name === 'columns')
    const links = columns && 'fields' in columns && columns.fields.find((field) => 'name' in field && field.name === 'links')
    const url = links && 'fields' in links && links.fields.find((field) => 'name' in field && field.name === 'url')
    expect(url && 'validate' in url && url.validate?.('/shop', {} as never)).toBe(true)
    expect(url && 'validate' in url && url.validate?.('https://example.com/help', {} as never)).toBe(true)
    expect(url && 'validate' in url && url.validate?.('javascript:alert(1)', {} as never)).toBeTypeOf('string')
  })
})
