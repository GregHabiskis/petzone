import type { Access } from 'payload'
import { describe, expect, it } from 'vitest'
import { Customers, Users } from './Users'

const fieldNames = (fields: typeof Users.fields) => fields.map((field) => 'name' in field ? field.name : '')

function accessResult(access: unknown, user: unknown): unknown {
  if (typeof access !== 'function') return access
  return access({ req: { user } } as Parameters<Access>[0])
}

describe('Payload identity collections', () => {
  it('keeps admin users staff-only without customer profile fields', () => {
    expect(fieldNames(Users.fields)).toEqual(['role'])
    const role = Users.fields.find((field) => 'name' in field && field.name === 'role')
    expect(role && 'options' in role ? role.options : []).toEqual(['admin', 'editor'])
  })

  it('keeps storefront customer profiles out of the admin panel', () => {
    expect(Customers.admin && 'hidden' in Customers.admin ? Customers.admin.hidden : false).toBe(true)
    expect(fieldNames(Customers.fields)).toEqual([
      'firstName', 'lastName', 'phone', 'streetAddress', 'city', 'postalCode',
    ])
  })

  it('gives customers a 7-day session while staff keep the Payload default', () => {
    const authOf = (collection: typeof Users) => (typeof collection.auth === 'object' ? collection.auth : {})
    expect(authOf(Customers).tokenExpiration).toBe(60 * 60 * 24 * 7)
    expect(authOf(Users).tokenExpiration).toBeUndefined()
  })

  it('denies generic customer mutations and lets only admins delete staff users', () => {
    const customer = { id: 7, collection: 'customers' }
    const editor = { id: 8, collection: 'users', role: 'editor' }
    const admin = { id: 9, collection: 'users', role: 'admin' }

    expect(accessResult(Customers.access?.create, customer)).toBe(false)
    expect(accessResult(Customers.access?.update, customer)).toBe(false)
    expect(accessResult(Customers.access?.delete, customer)).toBe(false)
    expect(accessResult(Users.access?.delete, editor)).toBe(false)
    expect(accessResult(Users.access?.delete, admin)).toBe(true)
  })
})
