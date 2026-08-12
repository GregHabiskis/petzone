import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'

describe('popup migration', () => {
  it('creates the popup media, popup targeting, relationship, and deny-by-default structures', async () => {
    const source = await readFile(`${process.cwd()}/src/migrations/20260812_140000_add_popup_manager.ts`, 'utf8')
    expect(source).toContain('CREATE TYPE "public"."enum_popups_display_location"')
    expect(source).toContain('CREATE TABLE "popup_media"')
    expect(source).toContain('CREATE TABLE "popups"')
    expect(source).toContain('payload_locked_documents_rels_popup_media_fk')
    expect(source).toContain('payload_locked_documents_rels_popups_fk')
    expect(source).toContain('petzone_data_api_deny_all')
    expect(source).toContain('DROP TABLE IF EXISTS "popups" CASCADE')
  })
})
