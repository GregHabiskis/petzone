/**
 * Payload may return absolute media URLs built from serverURL
 * (e.g. https://petzone.com.bd/api/media/file/x.jpg?prefix=media).
 * next/image rejects unconfigured remote hosts; same-origin relative paths work.
 */
export const FALLBACK_PRODUCT_IMAGE = '/media/petzone-logo.png'

function encodeMediaPath(pathname: string): string {
  return pathname
    .split('/')
    .map((segment, index) => {
      if (index === 0 || !segment) return segment
      try {
        return encodeURIComponent(decodeURIComponent(segment))
      } catch {
        return encodeURIComponent(segment)
      }
    })
    .join('/')
}

export function normalizeMediaURL(value: string | null | undefined): string | undefined {
  if (typeof value !== 'string' || !value) return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    const [pathname, search = ''] = trimmed.split('?', 2)
    if (pathname.startsWith('/api/media/') || pathname.startsWith('/media/') || pathname.startsWith('/api/popup-media/')) {
      return search ? `${encodeMediaPath(pathname)}?${search}` : encodeMediaPath(pathname)
    }
    return trimmed
  }

  try {
    const url = new URL(trimmed)
    if (url.pathname.startsWith('/api/media/') || url.pathname.startsWith('/media/') || url.pathname.startsWith('/api/popup-media/')) {
      return `${encodeMediaPath(url.pathname)}${url.search}`
    }
    if (url.protocol === 'http:' || url.protocol === 'https:') return trimmed
  } catch {
    return undefined
  }

  return undefined
}

export function storefrontImageSrc(value: string | null | undefined, fallback = FALLBACK_PRODUCT_IMAGE): string {
  return normalizeMediaURL(value) ?? fallback
}
