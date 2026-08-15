import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/script', () => ({ default: ({ id, src, children }: { id?: string; src?: string; children?: React.ReactNode }) => <div data-testid={id} data-src={src}>{children}</div> }))
vi.mock('next/navigation', () => ({ usePathname: () => '/', useSearchParams: () => new URLSearchParams() }))

import { AnalyticsConsent } from './analytics-consent'

describe('AnalyticsConsent', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it('does not load trackers before affirmative consent', () => {
    render(<AnalyticsConsent ga4ID="G-TEST123" metaPixelID="123456789" consentText="May we use analytics?" />)
    expect(screen.queryByTestId('petzone-ga4-loader')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Accept analytics' }))
    expect(screen.getByTestId('petzone-ga4-loader')).toHaveAttribute('data-src', expect.stringContaining('G-TEST123'))
    expect(screen.getByTestId('petzone-meta-pixel')).toBeInTheDocument()
  })

  it('stays completely dormant when no tracker is configured', () => {
    localStorage.setItem('petzone-analytics-consent-v1', 'accepted')
    const dataLayer = [{ event: 'existing' }]
    const gtag = vi.fn()
    const fbq = vi.fn()
    Object.assign(window, { dataLayer, gtag, fbq })

    const { container } = render(<AnalyticsConsent consentText="May we use analytics?" />)

    expect(container).toBeEmptyDOMElement()
    expect(screen.queryByTestId('petzone-ga4-loader')).not.toBeInTheDocument()
    expect(screen.queryByTestId('petzone-gtm')).not.toBeInTheDocument()
    expect(screen.queryByTestId('petzone-meta-pixel')).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Analytics preferences' })).not.toBeInTheDocument()
    expect(dataLayer).toEqual([{ event: 'existing' }])
    expect(gtag).not.toHaveBeenCalled()
    expect(fbq).not.toHaveBeenCalled()
    expect(document.cookie).toBe('')
  })

  it('uses GTM as the single loader when configured', () => {
    render(<AnalyticsConsent gtmID="GTM-TEST12" ga4ID="G-IGNORED" metaPixelID="123456789" />)
    fireEvent.click(screen.getByRole('button', { name: 'Accept analytics' }))
    expect(screen.getByTestId('petzone-gtm')).toBeInTheDocument()
    expect(screen.queryByTestId('petzone-ga4-loader')).not.toBeInTheDocument()
    expect(screen.queryByTestId('petzone-meta-pixel')).not.toBeInTheDocument()
  })

  it('uses controlled direct pageviews instead of automatic GA4 or Meta pageviews', () => {
    render(<AnalyticsConsent ga4ID="G-TEST123" metaPixelID="123456789" />)
    fireEvent.click(screen.getByRole('button', { name: 'Accept analytics' }))
    expect(screen.getByTestId('petzone-ga4-init')).toHaveTextContent('send_page_view:false')
    expect(screen.getByTestId('petzone-meta-pixel')).not.toHaveTextContent("track','PageView")
  })
})
