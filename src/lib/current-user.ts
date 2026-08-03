import { headers } from 'next/headers'
import { getCustomerFromHeaders } from './customer-session'
import { getPayloadClient } from './payload-client'

export async function getCurrentUser() {
  const payload = await getPayloadClient('getCurrentUser')
  const requestHeaders = await headers()
  const user = await getCustomerFromHeaders(payload, requestHeaders)
  return { payload, user }
}
