import { describe, expect, it } from 'vitest'
import { SiteSettings } from './SiteSettings'

describe('SiteSettings access', () => {
  it('allows public reads but restricts updates to staff users', () => {
    expect(SiteSettings.access?.read?.({ req: { user: null } } as never)).toBe(true)
    expect(SiteSettings.access?.update?.({ req: { user: { collection: 'customers', id: 7 } } } as never)).toBe(false)
    expect(SiteSettings.access?.update?.({ req: { user: { collection: 'users', role: 'editor', id: 2 } } } as never)).toBe(true)
  })
})
