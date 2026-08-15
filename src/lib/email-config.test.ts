// @vitest-environment node

import { afterEach, describe, expect, it, vi } from 'vitest'
import { getEmailConfig, getEmailRouting, hasEmailConfiguration } from './email-config'

afterEach(() => vi.unstubAllEnvs())

describe('Titan email configuration', () => {
  it('uses the production mailbox defaults without exposing a password', () => {
    vi.stubEnv('SMTP_USER', 'order@petzone.com.bd')
    vi.stubEnv('SMTP_PASS', 'secret-value')
    const config = getEmailConfig()
    expect(config.host).toBe('smtp.titan.email')
    expect(config.port).toBe(465)
    expect(config.secure).toBe(true)
    expect(config.requireTLS).toBe(false)
    expect(config.user).toBe('order@petzone.com.bd')
    expect(config.fromAddress).toBe('order@petzone.com.bd')
    expect(config.pass).toBe('secret-value')
  })

  it('accepts port 587 only with explicit STARTTLS', () => {
    vi.stubEnv('SMTP_PASS', 'secret-value')
    vi.stubEnv('SMTP_PORT', '587')
    vi.stubEnv('SMTP_SECURE', 'false')
    const config = getEmailConfig()
    expect(config.port).toBe(587)
    expect(config.secure).toBe(false)
    expect(config.requireTLS).toBe(true)
  })

  it.each([
    ['25', undefined],
    ['2525', undefined],
    ['465', 'false'],
    ['587', 'true'],
  ])('rejects insecure or unsupported SMTP settings (%s/%s)', (port, secure) => {
    vi.stubEnv('SMTP_PASS', 'secret-value')
    vi.stubEnv('SMTP_PORT', port)
    if (secure) vi.stubEnv('SMTP_SECURE', secure)
    expect(() => getEmailConfig()).toThrow()
  })

  it('rejects non-Titan SMTP hosts', () => {
    vi.stubEnv('SMTP_PASS', 'secret-value')
    vi.stubEnv('SMTP_HOST', 'smtp.example.com')
    expect(() => getEmailConfig()).toThrow('SMTP_HOST')
  })

  it('fails closed when SMTP credentials are incomplete', () => {
    expect(hasEmailConfiguration()).toBe(false)
    expect(() => getEmailConfig()).toThrow('SMTP_PASS')
  })

  it('routes admin mail to the transactional mailbox unless overridden', () => {
    expect(getEmailRouting().adminOrderEmail).toBe('order@petzone.com.bd')
    vi.stubEnv('ADMIN_ORDER_EMAIL', 'admin@example.com')
    expect(getEmailRouting().adminOrderEmail).toBe('admin@example.com')
  })
})
