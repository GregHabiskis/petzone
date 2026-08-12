'use client'

import Image from 'next/image'
import { X } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { resolvePopupTarget } from '@/lib/popup'
import type { StorefrontPopup } from '@/lib/storefront-popups'

const POPUP_DISMISSED_PREFIX = 'popup-dismissed:'
const POPUP_SEEN_PREFIX = 'popup-seen:'

function storageHas(key: string): boolean {
  try {
    return window.sessionStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

function storageSet(key: string): void {
  try {
    window.sessionStorage.setItem(key, '1')
  } catch {
    // Private browsing and blocked storage should not prevent the popup from working.
  }
}

export function SitePopup() {
  const pathname = usePathname() || '/'
  const [popup, setPopup] = useState<StorefrontPopup | null>(null)
  const [popupPath, setPopupPath] = useState<string | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (resolvePopupTarget(pathname).kind === 'excluded') return

    const controller = new AbortController()
    let current = true
    const query = new URLSearchParams({ path: pathname })
    fetch(`/api/store/popups?${query.toString()}`, { credentials: 'same-origin', signal: controller.signal })
      .then(async (response) => response.ok ? response.json() as Promise<{ popup?: StorefrontPopup | null }> : { popup: null })
      .then(({ popup: nextPopup }) => {
        if (!current || controller.signal.aborted) return
        if (!nextPopup || storageHas(`${POPUP_DISMISSED_PREFIX}${nextPopup.id}`) || storageHas(`${POPUP_SEEN_PREFIX}${nextPopup.id}`)) {
          setPopup(null)
          setPopupPath(pathname)
          return
        }
        storageSet(`${POPUP_SEEN_PREFIX}${nextPopup.id}`)
        setPopup(nextPopup)
        setPopupPath(pathname)
      })
      .catch(() => undefined)

    return () => {
      current = false
      controller.abort()
    }
  }, [pathname])

  const dismiss = useCallback(() => {
    if (popup) storageSet(`${POPUP_DISMISSED_PREFIX}${popup.id}`)
    setPopup(null)
  }, [popup])
  const visiblePopup = popupPath === pathname ? popup : null

  useEffect(() => {
    if (!visiblePopup) return
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    const siteContent = document.getElementById('site-content')
    const previousAriaHidden = siteContent?.getAttribute('aria-hidden')
    const previousInert = siteContent?.inert ?? false
    document.body.style.overflow = 'hidden'
    if (siteContent) {
      siteContent.inert = true
      siteContent.setAttribute('aria-hidden', 'true')
    }
    closeButtonRef.current?.focus()

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        dismiss()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]')]
      const first = focusable[0]
      const last = focusable.at(-1)
      if (!first || !last) return
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
      if (siteContent) {
        siteContent.inert = previousInert
        if (previousAriaHidden == null) siteContent.removeAttribute('aria-hidden')
        else siteContent.setAttribute('aria-hidden', previousAriaHidden)
      }
      previouslyFocused?.focus()
    }
  }, [dismiss, visiblePopup])

  if (!visiblePopup) return null
  const imageWidth = visiblePopup.image.width || 1080
  const imageHeight = visiblePopup.image.height || 1350
  const image = <Image src={visiblePopup.image.url} alt={visiblePopup.image.alt} width={imageWidth} height={imageHeight} priority={false} />
  const imageContent = visiblePopup.destinationURL
    ? <a className="site-popup-link" href={visiblePopup.destinationURL} target={visiblePopup.openLinkIn === 'new_tab' ? '_blank' : undefined} rel={visiblePopup.openLinkIn === 'new_tab' ? 'noopener noreferrer' : undefined}>{image}</a>
    : image

  return <div className="site-popup-layer">
    <button className="site-popup-backdrop" type="button" aria-label="Close popup" onClick={dismiss} />
    <div ref={dialogRef} className="site-popup-dialog" role="dialog" aria-modal="true" aria-labelledby="site-popup-title">
      <h2 id="site-popup-title" className="sr-only">Pet Zone promotion</h2>
      <button ref={closeButtonRef} className="site-popup-close" type="button" aria-label="Close popup" onClick={dismiss}><X aria-hidden="true" /></button>
      <div className="site-popup-media">{imageContent}</div>
    </div>
  </div>
}
