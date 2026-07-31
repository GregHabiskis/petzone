const BLOCKED_CUSTOMER_AUTH_OPERATIONS = [
  'forgotPasswordCustomer',
  'loginCustomer',
  'logoutCustomer',
  'refreshCustomer',
  'resetPasswordCustomer',
  'unlockCustomer',
  'verifyCustomer',
] as const

export function isBlockedCustomerRESTPath(slug: readonly string[] | undefined): boolean {
  return slug?.[0] === 'customers'
}

export function isBlockedCustomerGraphQLQuery(query: string): boolean {
  const tokens = new Set(query.match(/\b[A-Za-z_][A-Za-z0-9_]*\b/g) ?? [])
  return BLOCKED_CUSTOMER_AUTH_OPERATIONS.some((operation) => tokens.has(operation))
}
