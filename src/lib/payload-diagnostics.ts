export type PayloadDiagnosticContext = {
  event: 'payload-initialization-failed' | 'payload-query-failed' | 'payload-configuration-invalid' | 'payload-content-invalid' | 'checkout-validation-failed' | 'order-creation-failed'
  operation: string
  collection?: string
  caller?: string
  route?: string
  requestId?: string
  stage?: string
  fields?: string[]
  field?: string
  depth?: number
  limit?: number
}

function redact(value: string): string {
  return value
    .replace(/postgres(?:ql)?:\/\/[^\s"'`]+/gi, '[redacted-database-url]')
    .replace(/([?&#](?:token|reset[-_]?token|verification[-_]?token|verify[-_]?token|auth[-_]?token|access[-_]?token)=)[^&#\s"']+/gi, '$1[redacted]')
    .replace(/\b(password|passwd|secret|token|authorization|cookie)\b(\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;}\]]+)/gi, '$1$2[redacted]')
    .replace(/\b(?:\+?88)?01[3-9]\d{8}\b/g, '[redacted-phone]')
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, '[redacted-email]')
}

function errorDetails(error: unknown): { name: string; message: string; code?: string; stack?: string } {
  if (error instanceof Error) {
    const code = (error as Error & { code?: unknown }).code
    return {
      name: error.name,
      message: redact(error.message).slice(0, 2_000),
      ...(typeof code === 'string' || typeof code === 'number' ? { code: String(code) } : {}),
      ...(error.stack ? { stack: redact(error.stack).slice(0, 6_000) } : {}),
    }
  }

  return { name: 'UnknownError', message: redact(String(error)).slice(0, 2_000) }
}

/** Logs safe context while rethrowing the original error unchanged. */
export function logPayloadDiagnostic(context: PayloadDiagnosticContext, error: unknown): void {
  console.error(JSON.stringify({ ...context, error: errorDetails(error) }))
}
