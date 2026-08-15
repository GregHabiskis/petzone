import { describe, expect, it } from 'vitest'
import { sanitizeEmailDeliveryError, sanitizeNotificationWorkerError } from './email-errors'

describe('email delivery errors', () => {
  it('keeps SMTP auth failures bounded and secret-free', () => {
    const error = sanitizeEmailDeliveryError(Object.assign(new Error('AUTH failed user=order@petzone.com.bd password=super-secret recipient=customer@example.com response=535 private'), { code: 'EAUTH', responseCode: 535 }))
    expect(error.code).toBe('SMTP_AUTH_FAILED')
    expect(error.message).toBe('The SMTP server rejected authentication.')
    expect(error.message).not.toContain('super-secret')
    expect(error.message).not.toContain('customer@example.com')
  })

  it('does not rethrow arbitrary worker error text into a job record', () => {
    const error = sanitizeNotificationWorkerError(new Error('token=verification-secret recipient=customer@example.com'))
    expect(error.message).not.toContain('verification-secret')
    expect(error.message).not.toContain('customer@example.com')
  })
})
