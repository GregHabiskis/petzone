const DEFAULT_SMTP_HOST = 'smtp.titan.email'
const DEFAULT_SMTP_PORT = 465
const DEFAULT_SMTP_USER = 'order@petzone.com.bd'
const DEFAULT_FROM_ADDRESS = 'order@petzone.com.bd'
const DEFAULT_FROM_NAME = 'PetZone'
const ALLOWED_SMTP_HOST = 'smtp.titan.email'

function optionalString(value: string | undefined): string | undefined {
  const trimmed = value?.trim()
  return trimmed || undefined
}

function requiredString(name: string, value: string | undefined): string {
  const result = optionalString(value)
  if (!result) throw new Error(`${name} is required for transactional email.`)
  return result
}

function emailAddress(name: string, value: string | undefined, fallback?: string): string {
  const result = optionalString(value) ?? fallback
  if (!result || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) throw new Error(`${name} must be a valid email address.`)
  return result
}

function smtpPort(value: string | undefined): 465 | 587 {
  if (!value) return DEFAULT_SMTP_PORT
  const port = Number(value)
  if (port !== 465 && port !== 587) throw new Error('SMTP_PORT must be 465 (implicit TLS) or 587 (STARTTLS).')
  return port
}

function smtpSecure(value: string | undefined, port: 465 | 587): boolean {
  if (!value) return port === 465
  if (value === 'true') return true
  if (value === 'false') return false
  throw new Error('SMTP_SECURE must be true or false.')
}

function smtpHost(value: string | undefined): string {
  const host = optionalString(value) ?? DEFAULT_SMTP_HOST
  if (host.toLowerCase() !== ALLOWED_SMTP_HOST) throw new Error(`SMTP_HOST must be ${ALLOWED_SMTP_HOST}.`)
  return ALLOWED_SMTP_HOST
}

export type EmailConfig = {
  host: string
  port: number
  secure: boolean
  requireTLS: boolean
  user: string
  pass: string
  fromAddress: string
  fromName: string
  replyTo?: string
  adminOrderEmail: string
}

export type EmailRouting = {
  replyTo?: string
  adminOrderEmail: string
}

export function getEmailConfig(): EmailConfig {
  const port = smtpPort(process.env.SMTP_PORT)
  const secure = smtpSecure(process.env.SMTP_SECURE, port)
  if (port === 465 && !secure) throw new Error('SMTP port 465 requires implicit TLS with SMTP_SECURE=true.')
  if (port === 587 && secure) throw new Error('SMTP port 587 requires STARTTLS with SMTP_SECURE=false.')
  const fromAddress = emailAddress('EMAIL_FROM_ADDRESS', process.env.EMAIL_FROM_ADDRESS, DEFAULT_FROM_ADDRESS)
  const adminOrderEmail = emailAddress('ADMIN_ORDER_EMAIL', process.env.ADMIN_ORDER_EMAIL, fromAddress)
  const replyTo = optionalString(process.env.EMAIL_REPLY_TO)

  return {
    host: smtpHost(process.env.SMTP_HOST),
    port,
    secure,
    requireTLS: port === 587,
    user: optionalString(process.env.SMTP_USER) ?? DEFAULT_SMTP_USER,
    pass: requiredString('SMTP_PASS', process.env.SMTP_PASS),
    fromAddress,
    fromName: optionalString(process.env.EMAIL_FROM_NAME) ?? DEFAULT_FROM_NAME,
    ...(replyTo ? { replyTo: emailAddress('EMAIL_REPLY_TO', replyTo) } : {}),
    adminOrderEmail,
  }
}

export function hasEmailConfiguration(): boolean {
  if (!optionalString(process.env.SMTP_PASS)) return false
  try {
    getEmailConfig()
    return true
  } catch {
    return false
  }
}

export function getEmailRouting(): EmailRouting {
  const fromAddress = emailAddress('EMAIL_FROM_ADDRESS', process.env.EMAIL_FROM_ADDRESS, DEFAULT_FROM_ADDRESS)
  const replyTo = optionalString(process.env.EMAIL_REPLY_TO)
  return {
    ...(replyTo ? { replyTo: emailAddress('EMAIL_REPLY_TO', replyTo) } : {}),
    adminOrderEmail: emailAddress('ADMIN_ORDER_EMAIL', process.env.ADMIN_ORDER_EMAIL, fromAddress),
  }
}
