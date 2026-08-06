export type PayloadDiagnosticContext = {
  event: 'payload-initialization-failed' | 'payload-query-failed' | 'payload-configuration-invalid' | 'payload-content-invalid'
  operation: string
  collection?: string
  caller?: string
  route?: string
  requestId?: string
  field?: string
  depth?: number
  limit?: number
}

function redact(value: string): string {
  return value
    .replace(/postgres(?:ql)?:\/\/[^\s"'`]+/gi, '[redacted-database-url]')
    .replace(/\b(password|passwd|secret|token|authorization|cookie)\b(\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;}\]]+)/gi, '$1$2[redacted]')
}

function errorDetails(error: unknown): { name: string; message: string; stack?: string } {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: redact(error.message),
      ...(error.stack ? { stack: redact(error.stack) } : {}),
    }
  }

  return { name: 'UnknownError', message: redact(String(error)) }
}

/** Logs safe context while rethrowing the original error unchanged. */
export function logPayloadDiagnostic(context: PayloadDiagnosticContext, error: unknown): void {
  console.error(JSON.stringify({ ...context, error: errorDetails(error) }))
}
