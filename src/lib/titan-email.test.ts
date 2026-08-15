// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  nodemailerAdapter: vi.fn(),
  sendEmail: vi.fn(async () => ({ messageId: 'test-message' })),
}))

vi.mock('@payloadcms/email-nodemailer', () => ({ nodemailerAdapter: mocks.nodemailerAdapter }))

import { createTitanEmailAdapter } from './titan-email'

beforeEach(() => {
  mocks.sendEmail.mockClear()
  mocks.nodemailerAdapter.mockImplementation(async (options: { defaultFromAddress: string; defaultFromName: string }) => () => ({
    name: 'nodemailer',
    defaultFromAddress: options.defaultFromAddress,
    defaultFromName: options.defaultFromName,
    sendEmail: mocks.sendEmail,
  }))
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('Titan email adapter', () => {
  it('does not allow a message to override the configured From address', async () => {
    vi.stubEnv('SMTP_PASS', 'test-only-secret')
    const adapter = await createTitanEmailAdapter()
    const email = adapter({ payload: {} as never })

    await email.sendEmail({
      from: 'Customer <customer@example.com>',
      replyTo: 'support@example.com',
      to: 'recipient@example.com',
      subject: 'Test',
      text: 'Test',
    })

    expect(mocks.sendEmail).toHaveBeenCalledWith(expect.objectContaining({
      from: { address: 'order@petzone.com.bd', name: 'PetZone' },
      replyTo: 'support@example.com',
    }))
  })
})
