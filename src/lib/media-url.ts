/**
 * Payload may return absolute media URLs built from serverURL
 * (e.g. https://petzonekhulna.netlify.app/api/media/file/x.jpg?prefix=media).
 * next/image rejects unconfigured remote hosts; same-origin relative paths work.
 */
export function normalizeMediaURL(value: string | null | undefined): string | undefined {
  if (!value) return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed

  try {
    const url = new URL(trimmed)
    if (url.pathname.startsWith('/api/media/') || url.pathname.startsWith('/media/')) {
      return `${url.pathname}${url.search}`
    }
  } catch {
    return undefined
  }

  return trimmed
}
