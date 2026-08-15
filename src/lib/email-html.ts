export function escapeHTML(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function safeEmail(value: unknown): string | undefined {
  const email = typeof value === 'string' ? value.trim() : ''
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : undefined
}

export function absoluteURL(path: string): string {
  const base = process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'http://localhost:3000'
  if (process.env.NODE_ENV === 'production' && !process.env.NEXT_PUBLIC_SITE_URL?.trim()) throw new Error('NEXT_PUBLIC_SITE_URL is required for production email links.')
  const url = new URL(path, base.endsWith('/') ? base : `${base}/`)
  if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:') throw new Error('Production email links must use HTTPS.')
  return url.toString()
}

export function textToHTML(value: unknown): string {
  return escapeHTML(value).replaceAll('\n', '<br>')
}

export function emailLayout(title: string, content: string, plainText: string): { html: string; text: string } {
  const safeTitle = escapeHTML(title)
  const safeContent = content
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${safeTitle}</title></head><body style="margin:0;background:#f8f3eb;color:#183b3d;font-family:Arial,Helvetica,sans-serif;line-height:1.55"><div style="max-width:640px;margin:0 auto;padding:28px 16px"><div style="background:#ffffff;border-radius:18px;padding:28px;border:1px solid #e7ded1"><p style="margin:0 0 24px;font-size:24px;font-weight:700;color:#183b3d">Pet Zone</p><h1 style="font-size:24px;line-height:1.2;margin:0 0 20px;color:#183b3d">${safeTitle}</h1>${safeContent}<hr style="border:0;border-top:1px solid #e7ded1;margin:28px 0"><p style="font-size:13px;color:#617477;margin:0">Pet Zone Bangladesh<br><a href="${escapeHTML(absoluteURL('/'))}" style="color:#ee5f27">petzone.com.bd</a></p></div></div></body></html>`
  return { html, text: plainText }
}
