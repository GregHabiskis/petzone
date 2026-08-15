import { nodemailerAdapter } from '@payloadcms/email-nodemailer'
import type { EmailAdapter } from 'payload'
import { getEmailConfig, hasEmailConfiguration } from './email-config'

/**
 * Keep the application bootable for local tests without ever falling back to
 * Payload's console adapter. Missing production credentials make delivery
 * fail closed instead of leaking recipients into logs.
 */
export async function createTitanEmailAdapter(): Promise<EmailAdapter> {
  if (!hasEmailConfiguration()) {
    return () => ({
      name: 'titan-smtp-unconfigured',
      defaultFromAddress: 'order@petzone.com.bd',
      defaultFromName: 'PetZone',
      sendEmail: async () => { throw new Error('Titan SMTP is not configured.') },
    })
  }

  const config = getEmailConfig()
  const adapter = await nodemailerAdapter({
    defaultFromAddress: config.fromAddress,
    defaultFromName: config.fromName,
    skipVerify: true,
    transportOptions: {
      host: config.host,
      port: config.port,
      secure: config.secure,
      requireTLS: config.requireTLS,
      auth: { user: config.user, pass: config.pass },
      tls: { rejectUnauthorized: true },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    },
  })
  return ({ payload }) => {
    const email = adapter({ payload })
    return {
      ...email,
      sendEmail: (message) => email.sendEmail({
        ...message,
        from: { address: config.fromAddress, name: config.fromName },
      }),
    }
  }
}
