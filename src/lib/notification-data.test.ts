import { describe, expect, it } from 'vitest'
import { sanitizeNotificationPayload } from './notification-data'

describe('notification payload sanitization', () => {
  it('removes authentication, payment, and credential secrets from persisted intent data', () => {
    const result = sanitizeNotificationPayload({
      customer: 'Customer',
      token: 'verification-secret',
      reset_token: 'reset-secret',
      accessToken: 'access-secret',
      password: 'password-secret',
      bkashTransactionId: 'TXN-SECRET',
      safe: 'retained',
    })
    expect(result).toEqual({ customer: 'Customer', safe: 'retained' })
  })
})
