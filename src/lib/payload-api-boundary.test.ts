import { describe, expect, it } from 'vitest'
import { isBlockedCustomerGraphQLQuery, isBlockedCustomerRESTPath } from './payload-api-boundary'

describe('Payload customer API boundary', () => {
  it('blocks every REST path rooted at the customers collection', () => {
    expect(isBlockedCustomerRESTPath(['customers'])).toBe(true)
    expect(isBlockedCustomerRESTPath(['customers', 'login'])).toBe(true)
    expect(isBlockedCustomerRESTPath(['customers', '123', 'versions'])).toBe(true)
    expect(isBlockedCustomerRESTPath(['products', '123'])).toBe(false)
    expect(isBlockedCustomerRESTPath(undefined)).toBe(false)
  })

  it('blocks customer authentication operations without blocking unrelated GraphQL', () => {
    expect(isBlockedCustomerGraphQLQuery('mutation { loginCustomer(email: "x", password: "y") { token } }')).toBe(true)
    expect(isBlockedCustomerGraphQLQuery('mutation { refreshCustomer { refreshedToken } }')).toBe(true)
    expect(isBlockedCustomerGraphQLQuery('query { products { docs { id } } }')).toBe(false)
    expect(isBlockedCustomerGraphQLQuery('query { customers { docs { id } } }')).toBe(false)
  })
})
