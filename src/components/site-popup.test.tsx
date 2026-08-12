import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ pathname: '/', fetch: vi.fn() }))

vi.mock('next/navigation', () => ({ usePathname: () => mocks.pathname }))
vi.mock('next/image', () => ({
  default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} />,
}))

import { SitePopup } from './site-popup'

const popup = {
  id: 'popup-1',
  image: { url: '/api/popup-media/file/offer.webp', alt: 'Offer', width: 1080, height: 1350 },
  destinationURL: '/offer-zone',
  openLinkIn: 'new_tab' as const,
}

describe('SitePopup', () => {
  beforeEach(() => {
    mocks.pathname = '/'
    mocks.fetch.mockReset()
    mocks.fetch.mockResolvedValue({ ok: true, json: async () => ({ popup }) })
    vi.stubGlobal('fetch', mocks.fetch)
    sessionStorage.clear()
    document.body.innerHTML = '<div id="site-content"><button>Underlying action</button></div>'
  })

  afterEach(() => {
    cleanup()
    sessionStorage.clear()
    document.body.innerHTML = ''
  })

  it('shows one accessible modal, traps focus, and restores focus after Escape', async () => {
    const underlying = document.querySelector('button') as HTMLButtonElement
    underlying.focus()
    render(<SitePopup />)

    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    expect(screen.getByRole('img', { name: 'Offer' })).toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveAttribute('rel', 'noopener noreferrer')
    await waitFor(() => expect(document.getElementById('site-content')).toHaveAttribute('aria-hidden', 'true'))
    expect(document.getElementById('site-content')).toHaveProperty('inert', true)

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.activeElement).toBe(underlying)
    expect(document.getElementById('site-content')).not.toHaveAttribute('aria-hidden')
  })

  it('does not show the same popup again after dismissal in the session', async () => {
    render(<SitePopup />)
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('dialog').querySelector('.site-popup-close') as HTMLButtonElement)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    cleanup()
    render(<SitePopup />)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('does not let Strict Mode abort suppress the second request', async () => {
    render(<StrictMode><SitePopup /></StrictMode>)
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    expect(mocks.fetch).toHaveBeenCalledTimes(2)
  })
})
