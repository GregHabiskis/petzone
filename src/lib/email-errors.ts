export const emailDeliveryErrorCodes = [
  'SMTP_AUTH_FAILED',
  'SMTP_CONNECTION_FAILED',
  'SMTP_TLS_FAILED',
  'SMTP_TIMEOUT',
  'SMTP_REJECTED',
  'EMAIL_DELIVERY_FAILED',
] as const

export type EmailDeliveryErrorCode = (typeof emailDeliveryErrorCodes)[number]

const messages: Record<EmailDeliveryErrorCode, string> = {
  SMTP_AUTH_FAILED: 'The SMTP server rejected authentication.',
  SMTP_CONNECTION_FAILED: 'The SMTP server could not be reached.',
  SMTP_TLS_FAILED: 'The SMTP TLS negotiation failed.',
  SMTP_TIMEOUT: 'The SMTP server timed out.',
  SMTP_REJECTED: 'The SMTP server rejected the message.',
  EMAIL_DELIVERY_FAILED: 'The email could not be delivered.',
}

type ProviderError = {
  code?: unknown
  responseCode?: unknown
  command?: unknown
  message?: unknown
}

function providerError(error: unknown): ProviderError {
  return error && typeof error === 'object' ? error as ProviderError : {}
}

function lower(value: unknown): string {
  return typeof value === 'string' ? value.toLowerCase() : ''
}

export function classifyEmailDeliveryError(error: unknown): EmailDeliveryErrorCode {
  const source = providerError(error)
  const code = lower(source.code)
  const command = lower(source.command)
  const message = lower(source.message)
  const responseCode = typeof source.responseCode === 'number' ? source.responseCode : Number(source.responseCode)

  if (code === 'eauth' || responseCode === 535 || responseCode === 534 || command === 'auth' || message.includes('authentication')) return 'SMTP_AUTH_FAILED'
  if (code === 'etls' || command === 'starttls' || message.includes('tls') || message.includes('certificate')) return 'SMTP_TLS_FAILED'
  if (code === 'etimedout' || message.includes('timed out') || message.includes('timeout')) return 'SMTP_TIMEOUT'
  if (['econnection', 'econnrefused', 'econnreset', 'enotfound', 'ehostunreach', 'enetunreach', 'epipe', 'esocket'].includes(code)) return 'SMTP_CONNECTION_FAILED'
  if (Number.isInteger(responseCode) && responseCode >= 400) return 'SMTP_REJECTED'
  if (code === 'eenvelope' || code === 'emessage') return 'SMTP_REJECTED'
  return 'EMAIL_DELIVERY_FAILED'
}

export class SanitizedEmailDeliveryError extends Error {
  readonly code: EmailDeliveryErrorCode

  constructor(code: EmailDeliveryErrorCode) {
    super(messages[code])
    this.name = 'EmailDeliveryError'
    this.code = code
  }
}

export function sanitizeEmailDeliveryError(error: unknown): SanitizedEmailDeliveryError {
  if (error instanceof SanitizedEmailDeliveryError) return error
  return new SanitizedEmailDeliveryError(classifyEmailDeliveryError(error))
}

export function sanitizeNotificationWorkerError(error: unknown): Error {
  if (error instanceof SanitizedEmailDeliveryError) {
    const safe = new Error(`${error.code}: ${error.message}`)
    safe.name = error.name
    Object.defineProperty(safe, 'code', { value: error.code, enumerable: true })
    return safe
  }
  const safe = new Error('The notification worker could not complete this delivery cycle.')
  safe.name = 'NotificationWorkerError'
  Object.defineProperty(safe, 'code', { value: 'NOTIFICATION_WORKER_FAILED', enumerable: true })
  return safe
}
