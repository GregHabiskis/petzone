const sensitiveAuthParameterPattern = /^(?:auth|reset|verification|verify).*token$/i

export function isSensitiveAuthQueryParameter(name: string): boolean {
  const normalized = name.replaceAll('-', '').replaceAll('_', '').toLowerCase()
  return normalized === 'token' || /^(?:auth|access|id|refresh|reset|verification|verify).*token$/.test(normalized) || sensitiveAuthParameterPattern.test(normalized)
}

export function sanitizeSensitiveAuthSearch(search: string): string {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  for (const name of Array.from(params.keys())) {
    if (isSensitiveAuthQueryParameter(name)) params.delete(name)
  }
  return params.toString()
}

export function removeSensitiveAuthQueryParametersFromBrowserURL(): void {
  if (typeof window === 'undefined') return

  const url = new URL(window.location.href)
  const search = sanitizeSensitiveAuthSearch(url.search)
  const currentSearch = url.search.startsWith('?') ? url.search.slice(1) : url.search
  if (search === currentSearch) return

  const nextURL = `${url.pathname}${search ? `?${search}` : ''}${url.hash}`
  window.history.replaceState(window.history.state, '', nextURL)
}

export function consumeSensitiveAuthTokenFromBrowserURL(): string {
  if (typeof window === 'undefined') return ''

  const url = new URL(window.location.href)
  const fragment = new URLSearchParams(url.hash.startsWith('#') ? url.hash.slice(1) : url.hash)
  let token = ''
  for (const name of Array.from(fragment.keys())) {
    if (!isSensitiveAuthQueryParameter(name)) continue
    if (!token) token = fragment.get(name) || ''
    fragment.delete(name)
  }

  const search = sanitizeSensitiveAuthSearch(url.search)
  const nextHash = fragment.toString()
  const nextURL = `${url.pathname}${search ? `?${search}` : ''}${nextHash ? `#${nextHash}` : ''}`
  if (nextURL !== `${url.pathname}${url.search}${url.hash}`) {
    window.history.replaceState(window.history.state, '', nextURL)
  }
  return token
}
